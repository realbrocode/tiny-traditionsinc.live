'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { connect, type Msg, type Transport } from '@/lib/room/transport';
import { canSeal, keyId, makeKeyPair, sharedKey, unseal, type KeyPairJwk, type Sealed } from '@/lib/room/seal';
import { AVATARS } from '@/lib/cast';
import { cleanName } from '@/lib/room/codes';
import { Character } from '../cast/Character';
import { Logo } from '../ui/Logo';
import { bell, CHIME, primeAudio, vibrate } from '@/lib/audio';
import { GAME_BY_SLUG } from '@/lib/games/registry';
import type { SvgName } from '@/lib/svg.generated';

export interface Me { id: string; name: string; avatar: string }
export interface PhoneProps<V = unknown, P = unknown> { view: V; me: Me; send: (action: { type: string } & Record<string, unknown>) => void; direct: Record<string, unknown> | null; priv: P | null }

const PHONES: Record<string, React.ComponentType<PhoneProps<any, any>>> = { // eslint-disable-line @typescript-eslint/no-explicit-any
  'roll-and-swap': dynamic(() => import('./RollAndSwapPhone')),
  bingo: dynamic(() => import('./BingoPhone')),
  trivia: dynamic(() => import('./TriviaPhone')),
  'most-likely-to': dynamic(() => import('./MostLikelyPhone')),
  'this-or-that': dynamic(() => import('./ThisOrThatPhone')),
  charades: dynamic(() => import('./CharadesPhone')),
  'three-in-five': dynamic(() => import('./ThreeInFivePhone')),
  'secret-mission': dynamic(() => import('./SecretMissionPhone')),
  'murder-mystery': dynamic(() => import('./MurderMysteryPhone')),
};

type Stage = 'loading' | 'missing' | 'join' | 'live' | 'kicked' | 'closed';

export function PlayerApp({ code }: { code: string }) {
  const [stage, setStage] = useState<Stage>('loading');
  const [game, setGame] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [view, setView] = useState<unknown>(null);
  const [direct, setDirect] = useState<Record<string, unknown> | null>(null);
  const [priv, setPriv] = useState<unknown>(null);
  const [connected, setConnected] = useState(false);
  const [hostHere, setHostHere] = useState(false);
  const tr = useRef<Transport | null>(null);
  const lsKey = `tt:player:${code}`;
  const viewRef = useRef(view);
  const pending = useRef<{ aid: string; action: Record<string, unknown>; at: number; last: number }[]>([]);
  const seq = useRef(0);
  const session = useRef(Math.random().toString(36).slice(2, 8));
  viewRef.current = view;
  // This phone's key pair for sealed private views (kept for the tab, like the player id). false = can't seal.
  const [keys, setKeys] = useState<KeyPairJwk | false | null>(null);
  const opened = useRef<Map<string, Promise<CryptoKey>>>(new Map());
  const lastPrivate = useRef(0);

  useEffect(() => {
    if (!me) return;
    if (!canSeal()) { setKeys(false); return; }
    const k = `tt:seal:${code}:${me.id}`;
    let saved: KeyPairJwk | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { /* ignore */ }
    if (saved?.pub && saved.priv) { setKeys(saved); return; }
    makeKeyPair().then((kp) => { try { sessionStorage.setItem(k, JSON.stringify(kp)); } catch { /* ignore */ } setKeys(kp); }).catch(() => setKeys(false));
  }, [me, code]);

  useEffect(() => {
    fetch(`/api/rooms/${code}`).then(async (r) => {
      if (!r.ok) { setStage('missing'); return; }
      const d = await r.json();
      setGame(d.game);
      let saved: Me | null = null;
      try { saved = JSON.parse(sessionStorage.getItem(lsKey) || 'null'); } catch { /* ignore */ }
      if (saved?.id) { setMe(saved); setStage('live'); } else setStage('join');
    }).catch(() => setStage('missing'));
  }, [code, lsKey]);

  useEffect(() => {
    if (stage !== 'live' || !me || keys === null) return;
    const t = connect(code, { key: `p-${me.id}`, role: 'player', id: me.id });
    tr.current = t;
    const pub = keys ? keys.pub : null;
    const hello = () => t.send({ t: 'hello', player: me, pub, seal: Boolean(keys) });
    const showPrivate = (data: Record<string, unknown>) => {
      const n = typeof data.n === 'number' ? data.n : 0;
      if (data.sealed && keys) {
        const sealed = data.sealed as Sealed;
        const kid = keyId(sealed.hpub);
        let k = opened.current.get(kid);
        if (!k) { k = sharedKey(keys.priv, sealed.hpub); opened.current.set(kid, k); }
        k.then((key) => unseal(key, sealed))
          .then((v) => { if (n >= lastPrivate.current) { lastPrivate.current = n; setPriv(v ?? null); } })
          .catch(() => opened.current.delete(kid));
      } else if (!keys && 'view' in data) setPriv(data.view ?? null);   // only a phone that can't seal accepts plain views
    };
    t.onStatus((ok) => { setConnected(ok); if (ok) hello(); });
    t.onPresence((metas) => setHostHere(metas.some((m) => m.role === 'host')));
    t.onMessage((m: Msg) => {
      if (m.t === 'view') setView(m.view);
      else if (m.t === 'host-hello') hello();
      else if (m.t === 'closed') setStage('closed');
      else if (m.t === 'direct' && (m.to === me.id || m.to === '*')) {
        const data = m.data as Record<string, unknown>;
        if (data.kind === 'kicked') { try { sessionStorage.removeItem(lsKey); } catch { /* ignore */ } setStage('kicked'); return; }
        if (data.kind === 'ack') { pending.current = pending.current.filter((x) => x.aid !== data.aid); return; }
        if (data.kind === 'private') { showPrivate(data); return; }
        if (data.kind === 'buzz') { vibrate([90, 50, 90]); bell(CHIME.small); }
        setDirect({ ...data, _at: Date.now() });
      }
    });
    // Ask again for the view until it arrives (the host may still be loading).
    const i = setInterval(() => { if (!viewRef.current) t.send({ t: 'sync', from: me.id, pub, seal: Boolean(keys) }); }, 2500);
    // Realtime can drop a message: resend actions the TV hasn't acknowledged yet.
    const r = setInterval(() => {
      const now = Date.now();
      pending.current = pending.current.filter((x) => now - x.at < 20_000);
      for (const x of pending.current) if (now - x.last > 900) { x.last = now; t.send({ t: 'action', from: me.id, aid: x.aid, action: x.action }); }
    }, 300);
    return () => { clearInterval(i); clearInterval(r); t.close(); tr.current = null; };
  }, [stage, me, code, lsKey, keys]);

  const send = useCallback((action: { type: string } & Record<string, unknown>) => {
    if (!me) return;
    const aid = `${session.current}-${++seq.current}`;
    const now = Date.now();
    pending.current.push({ aid, action, at: now, last: now });
    tr.current?.send({ t: 'action', from: me.id, aid, action });
  }, [me]);

  const meta = game ? GAME_BY_SLUG[game] : null;
  const Phone = game ? PHONES[game] : undefined;

  return (
    <div className="phone">
      <div className="phone-top">
        <Logo />
        {me && stage === 'live' && (
          <div className="me-chip">
            <span className="av"><Character name={me.avatar as SvgName} mood="still" /></span>
            <b>{me.name}</b>
            <span className={`dot ${connected && hostHere ? 'on' : ''}`} title={connected && hostHere ? 'Connected to the TV' : 'Connecting…'} />
          </div>
        )}
      </div>

      {stage === 'loading' && <Waiting text="Finding your room…" />}
      {stage === 'missing' && (
        <Notice who="penguin" title="Hmm, no room" text={`We couldn’t find room ${code}. Check the code on the TV, or ask the host to tap “Add phones” again.`} action={<a className="big-btn wide" href="/join">Try another code</a>} />
      )}
      {stage === 'kicked' && <Notice who="elf" title="You’ve left the room" text="The host removed you from this game. You can join again with a new name." action={<button className="big-btn wide" onClick={() => { setMe(null); setStage('join'); }}>Join again</button>} />}
      {stage === 'closed' && <Notice who="snowman" title="That’s a wrap!" text="The host closed the room. Thanks for playing!" action={<a className="big-btn wide" href="/">See all games</a>} />}

      {stage === 'join' && (
        <JoinForm code={code} gameTitle={meta?.title} onJoined={(p) => { try { sessionStorage.setItem(lsKey, JSON.stringify(p)); } catch { /* ignore */ } setMe(p); setStage('live'); }} />
      )}

      {stage === 'live' && me && (
        view && Phone ? <Phone view={view} me={me} send={send} direct={direct} priv={priv} /> :
          <Waiting text={hostHere ? 'You’re in! Watch the TV.' : 'You’re in! Waiting for the TV…'} />
      )}

      {stage === 'live' && me && (
        <button className="leave" onClick={() => { try { sessionStorage.removeItem(lsKey); } catch { /* ignore */ } tr.current?.close(); setMe(null); setView(null); setPriv(null); setStage('join'); }}>
          Not {me.name}? Change player
        </button>
      )}
    </div>
  );
}

function JoinForm({ code, gameTitle, onJoined }: { code: string; gameTitle?: string; onJoined: (p: Me) => void }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[Math.floor(Math.random() * 6)]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="tt-card peek phone-card" onSubmit={async (e) => {
      e.preventDefault();
      primeAudio();
      const n = cleanName(name);
      if (!n) { setErr('Type your first name so everyone knows it’s you.'); return; }
      setBusy(true);
      try {
        const r = await fetch(`/api/rooms/${code}/players`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n, avatar }) });
        const d = await r.json();
        if (!r.ok) { setErr(d.error); setBusy(false); return; }
        vibrate(40);
        onJoined(d.player);
      } catch {
        setErr('We couldn’t reach the room. Check your Wi-Fi and try again.');
        setBusy(false);
      }
    }}>
      <div className="peeker"><Character name={avatar as SvgName} mood="hop" moodKey={avatar} /></div>
      <h1 className="phone-title">{gameTitle ? `${gameTitle} LIVE` : 'Join the party'}</h1>
      <p className="phone-sub">Room <b>{code}</b> · no sign-up, just a first name.</p>
      <div className="field">
        <label htmlFor="pname">Your first name</label>
        <input id="pname" value={name} maxLength={16} autoComplete="given-name" autoFocus enterKeyHint="go"
          onChange={(e) => { setName(e.target.value); setErr(null); }} aria-invalid={!!err} aria-describedby={err ? 'pname-err' : undefined} />
        {err && <span className="err" id="pname-err" role="alert">{err}</span>}
      </div>
      <fieldset className="avatar-pick">
        <legend>Pick your character</legend>
        <div className="avatars">
          {AVATARS.map((a) => (
            <label key={a} className={a === avatar ? 'on' : ''}>
              <input type="radio" name="avatar" value={a} checked={a === avatar} onChange={() => setAvatar(a)} className="sr-only" />
              <Character name={a} mood="still" label={a} />
            </label>
          ))}
        </div>
      </fieldset>
      <button className="big-btn wide" type="submit" disabled={busy}>{busy ? 'Joining…' : 'Join the party'}</button>
      <p className="fine">We only keep your first name, and only for this party. Rooms are deleted after 12 hours.</p>
    </form>
  );
}

export function Waiting({ text }: { text: string }) {
  return (
    <div className="waiting">
      <div className="waiting-char"><Character name="snowman" mood="bounce" /></div>
      <p>{text}</p>
    </div>
  );
}

function Notice({ who, title, text, action }: { who: SvgName; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="tt-card peek phone-card">
      <div className="peeker"><Character name={who} mood="gasp" /></div>
      <h1 className="phone-title">{title}</h1>
      <p className="phone-sub">{text}</p>
      {action}
    </div>
  );
}
