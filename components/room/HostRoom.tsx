'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { connect, type Msg, type Transport } from '@/lib/room/transport';
import { canSeal, keyId, makeKeyPair, seal, sharedKey, type KeyPairJwk, type PublicJwk } from '@/lib/room/seal';
import type { GameSlug } from '@/lib/games/registry';
import { Character } from '../cast/Character';
import { Icon } from '../ui/Icon';
import type { SvgName } from '@/lib/svg.generated';
import { bell, CHIME, pop } from '@/lib/audio';
import { SVG } from '@/lib/svg.generated';

export interface RoomPlayer { id: string; name: string; avatar: string }
export type PhoneAction = { type: string } & Record<string, unknown>;

export interface HostRoom {
  status: 'off' | 'opening' | 'live' | 'error';
  /** True while a refreshed host is reconnecting to its saved room. Don't open a new one meanwhile. */
  resuming: boolean;
  error: string | null;
  code: string | null;
  joinUrl: string | null;
  roster: (RoomPlayer & { online: boolean })[];
  open: () => void;
  close: () => void;
  sendTo: (playerId: string, data: Record<string, unknown>) => void;
  broadcast: (data: Record<string, unknown>) => void;
  kick: (playerId: string) => void;
}

interface Saved { code: string; secret: string }

/**
 * The host side of a phone room. The host is the source of truth: phones send actions,
 * the host runs the reducer and broadcasts a "view" (what phones should show).
 */
export function useHostRoom(opts: {
  game: GameSlug;
  view: unknown;
  onPlayers: (players: RoomPlayer[]) => void;
  onAction: (playerId: string, action: PhoneAction) => void;
  /** Per-phone data that only that phone receives (e.g. a secret mission). */
  privateView?: (playerId: string) => unknown;
  /** Extra data saved with the room state on the server (e.g. a leaderboard to mirror into tables). */
  sync?: unknown;
}): HostRoom {
  const key = `tt:room:${opts.game}`;
  const [status, setStatus] = useState<HostRoom['status']>('off');
  const statusRef = useRef(status);
  statusRef.current = status;
  const [resuming, setResuming] = useState(false);
  const resumingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [roster, setRoster] = useState<RoomPlayer[]>([]);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const tr = useRef<Transport | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const viewJson = useMemo(() => JSON.stringify(opts.view ?? null), [opts.view]);
  const viewRef = useRef(viewJson);
  viewRef.current = viewJson;
  const rosterRef = useRef(roster);
  rosterRef.current = roster;

  const sendView = useCallback(() => tr.current?.send({ t: 'view', view: JSON.parse(viewRef.current) }), []);

  // Private views: send each phone its own, only when it changed (or when asked / on the heartbeat).
  const sentPrivate = useRef<Map<string, string>>(new Map());
  const handled = useRef<Map<string, Set<string>>>(new Map());
  // Private views are sealed to each phone's public key (see lib/room/seal.ts). A phone's first key is
  // pinned, so another device can't claim its id and receive its dossier.
  const hostKeys = useRef<Promise<KeyPairJwk> | null>(null);
  const pins = useRef<Map<string, PublicJwk>>(new Map());
  const plainOk = useRef<Set<string>>(new Set());   // phones that said they can't seal (no WebCrypto)
  const derived = useRef<Map<string, Promise<CryptoKey>>>(new Map());
  const seq = useRef(0);
  const pinsKey = `${key}:pins`;
  const savePins = useCallback(() => {
    try { localStorage.setItem(pinsKey, JSON.stringify(Object.fromEntries(pins.current))); } catch { /* ignore */ }
  }, [pinsKey]);
  const learnKey = useCallback((id: string, pub: unknown, sealable: unknown) => {
    if (pub && typeof pub === 'object' && keyId(pub as PublicJwk)) {
      if (!pins.current.has(id)) { pins.current.set(id, pub as PublicJwk); savePins(); }
    } else if (sealable === false && !pins.current.has(id)) plainOk.current.add(id);
  }, [savePins]);
  const sendPrivate = useCallback((ids: string[], force = false) => {
    const pv = latest.current.privateView;
    if (!pv || !tr.current) return;
    for (const id of ids) {
      const json = JSON.stringify(pv(id) ?? null);
      if (!force && sentPrivate.current.get(id) === json) continue;
      const pin = pins.current.get(id);
      if (!pin && !plainOk.current.has(id)) continue;   // no key yet: wait for the phone's hello
      sentPrivate.current.set(id, json);
      const n = seq.current = Math.max(seq.current + 1, Date.now());   // keeps rising across a TV reload
      if (!pin || !canSeal()) { tr.current.send({ t: 'direct', to: id, data: { kind: 'private', n, view: JSON.parse(json) } }); continue; }
      hostKeys.current ??= makeKeyPair();
      void (async () => {
        const hk = await hostKeys.current!;
        const kid = keyId(pin);
        let k = derived.current.get(kid);
        if (!k) { k = sharedKey(hk.priv, pin); derived.current.set(kid, k); }
        const sealed = await seal(await k, hk.pub, JSON.parse(json));
        tr.current?.send({ t: 'direct', to: id, data: { kind: 'private', n, sealed } });
      })().catch(() => { sentPrivate.current.delete(id); });
    }
  }, []);

  const attach = useCallback((s: Saved, initialRoster: RoomPlayer[]) => {
    tr.current?.close();
    setSaved(s);
    setRoster(initialRoster);
    const t = connect(s.code, { key: 'host', role: 'host' });
    tr.current = t;
    t.onStatus((ok) => { setStatus(ok ? 'live' : 'error'); if (ok) { t.send({ t: 'host-hello' }); sendView(); } else setError('Lost connection to the phones. Retrying…'); });
    t.onPresence((metas) => setOnline(new Set(metas.filter((m) => m.role === 'player' && m.id).map((m) => m.id!))));
    t.onMessage((m: Msg) => {
      if (m.t === 'hello' && m.player && typeof m.player === 'object') {
        const p = m.player as RoomPlayer;
        if (!p.id || !p.name) return;
        learnKey(p.id, m.pub, m.seal);
        setRoster((r) => {
          const i = r.findIndex((x) => x.id === p.id);
          if (i >= 0) { if (r[i].avatar === p.avatar && r[i].name === p.name) return r; const n = r.slice(); n[i] = { id: p.id, name: p.name, avatar: p.avatar }; return n; }
          bell(CHIME.small);
          return [...r, { id: p.id, name: p.name, avatar: p.avatar }];
        });
        sendView();
        sendPrivate([p.id], true);
      } else if (m.t === 'action' && typeof m.from === 'string' && m.action && typeof m.action === 'object') {
        if (!rosterRef.current.some((p) => p.id === m.from)) return; // ignore strangers and kicked players
        // Phones resend until acknowledged, so the same action can arrive twice: run it once.
        if (typeof m.aid === 'string') {
          t.send({ t: 'direct', to: m.from, data: { kind: 'ack', aid: m.aid } });
          const seenSet = handled.current.get(m.from) ?? new Set<string>();
          if (seenSet.has(m.aid)) return;
          seenSet.add(m.aid);
          if (seenSet.size > 200) seenSet.delete(seenSet.values().next().value!);
          handled.current.set(m.from, seenSet);
        }
        latest.current.onAction(m.from, m.action as PhoneAction);
      } else if (m.t === 'sync') {
        if (typeof m.from === 'string') learnKey(m.from, m.pub, m.seal);
        sendView();
        if (typeof m.from === 'string') sendPrivate([m.from], true);
      }
    });
  }, [sendView, sendPrivate, learnKey]);

  // Resume a room after a refresh.
  useEffect(() => {
    let s: Saved | null = null;
    try { s = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ }
    if (!s) return;
    try { pins.current = new Map(Object.entries(JSON.parse(localStorage.getItem(pinsKey) || '{}'))); } catch { /* ignore */ }
    resumingRef.current = true; setResuming(true);
    fetch(`/api/rooms/${s.code}/state`, { headers: { 'x-host-secret': s.secret } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setStatus('opening'); statusRef.current = 'opening'; attach(s!, Array.isArray(d.state?.roster) ? d.state.roster : []); })
      .catch(() => { try { localStorage.removeItem(key); localStorage.removeItem(pinsKey); } catch { /* ignore */ } pins.current.clear(); })
      .finally(() => { resumingRef.current = false; setResuming(false); });
    return () => { tr.current?.close(); tr.current = null; };
  }, [key, pinsKey, attach]);

  // Tell the game about the roster, once a room is attached (not the empty roster of a page that is still reconnecting).
  useEffect(() => { if (saved) latest.current.onPlayers(roster); }, [roster, saved]);

  // Broadcast the view whenever it changes, plus a slow heartbeat for anyone who missed one.
  useEffect(() => { if (status === 'live') sendView(); }, [viewJson, status, sendView]);
  useEffect(() => {
    if (status !== 'live') return;
    const i = setInterval(sendView, 5000);
    return () => clearInterval(i);
  }, [status, sendView]);
  useEffect(() => { if (status === 'live') sendPrivate(rosterRef.current.map((p) => p.id)); });
  useEffect(() => {
    if (status !== 'live' || !opts.privateView) return;
    // Resend every phone's private view now and then, spread out to stay under the realtime rate limit.
    let k = 0;
    const i = setInterval(() => {
      const r = rosterRef.current;
      if (r.length) sendPrivate([r[k++ % r.length].id], true);
    }, 700);
    return () => clearInterval(i);
  }, [status, sendPrivate, opts.privateView ? 1 : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist the important bits so a refreshed host resumes the room.
  const syncJson = JSON.stringify(opts.sync ?? null);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => {
      fetch(`/api/rooms/${saved.code}/state`, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-host-secret': saved.secret }, body: JSON.stringify({ roster, view: JSON.parse(viewJson), sync: JSON.parse(syncJson) }) }).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [saved, roster, viewJson, syncJson]);

  const open = useCallback(async () => {
    if (resumingRef.current || statusRef.current === 'opening' || statusRef.current === 'live') return;
    statusRef.current = 'opening';
    setStatus('opening'); setError(null);
    pins.current.clear(); plainOk.current.clear();
    try { localStorage.removeItem(pinsKey); } catch { /* ignore */ }
    try {
      const r = await fetch('/api/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: latest.current.game }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not open a room');
      const s = { code: d.code as string, secret: d.hostSecret as string };
      try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* ignore */ }
      attach(s, []);
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : 'Could not open a room');
    }
  }, [key, pinsKey, attach]);

  const close = useCallback(() => {
    tr.current?.send({ t: 'closed' });
    tr.current?.close(); tr.current = null;
    try { localStorage.removeItem(key); localStorage.removeItem(pinsKey); } catch { /* ignore */ }
    pins.current.clear(); plainOk.current.clear();
    setSaved(null); setRoster([]); setStatus('off'); sentPrivate.current.clear();
    latest.current.onPlayers([]);
  }, [key, pinsKey]);

  const sendTo = useCallback((playerId: string, data: Record<string, unknown>) => tr.current?.send({ t: 'direct', to: playerId, data }), []);
  const broadcast = useCallback((data: Record<string, unknown>) => tr.current?.send({ t: 'direct', to: '*', data }), []);
  const kick = useCallback((playerId: string) => {
    tr.current?.send({ t: 'direct', to: playerId, data: { kind: 'kicked' } });
    setRoster((r) => r.filter((p) => p.id !== playerId));
  }, []);

  const joinUrl = saved && typeof window !== 'undefined' ? `${window.location.origin}/join/${saved.code}` : null;
  return {
    status, resuming, error, code: saved?.code ?? null, joinUrl,
    roster: roster.map((p) => ({ ...p, online: online.has(p.id) })),
    open, close, sendTo, broadcast, kick,
  };
}

export function QR({ url }: { url: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    import('qrcode').then((Q) => Q.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#17120F', light: '#FFFFFF' } }))
      .then((s) => { if (live) setSvg(s); }).catch(() => {});
    return () => { live = false; };
  }, [url]);
  return <div className="qr" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />;
}

/** "Add phones": QR, room code, who's here. */
export function PhonesPanel({ room, onClose, hint }: { room: HostRoom; onClose: () => void; hint?: string }) {
  useEffect(() => { if (room.status === 'off') room.open(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Add phones" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet phones-sheet">
        <button className="close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        <h2>Add phones</h2>
        {room.status === 'error' && !room.code && (
          <>
            <p>{room.error}</p>
            <p>No problem: the game works great with one device passed around.</p>
            <div className="row"><button className="big-btn sm" onClick={room.open}>Try again</button></div>
          </>
        )}
        {room.status === 'opening' && !room.code && <p>Opening a room…</p>}
        {room.code && room.joinUrl && (
          <div className="phones-grid">
            <div className="phones-qr">
              <QR url={room.joinUrl} />
              <p className="phones-steps">Scan with your phone camera, or go to <b>{room.joinUrl.replace(/^https?:\/\//, '').replace(/\/join\/.*/, '/join')}</b> and type:</p>
              <div className="room-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
                {room.code.split('').map((c, i) => <span key={i}>{c}</span>)}
              </div>
            </div>
            <div className="phones-roster">
              <h3>{room.roster.length ? `${room.roster.length} joined` : 'Waiting for players…'}</h3>
              {hint && <p>{hint}</p>}
              <ul>
                {room.roster.map((p) => (
                  <li key={p.id} className={p.online ? 'on' : 'off'}>
                    <span className="av"><Character name={p.avatar as SvgName} mood="still" /></span>
                    <b>{p.name}</b>
                    <span className="dot" title={p.online ? 'Connected' : 'Not connected'} />
                    <button className="kick" aria-label={`Remove ${p.name}`} onClick={() => room.kick(p.id)}><Icon name="close" size={14} /></button>
                  </li>
                ))}
              </ul>
              <div className="row">
                <button className="big-btn sm" onClick={onClose}>{room.roster.length ? 'Let’s play' : 'Close'}</button>
                <button className="pill-btn" style={{ background: 'rgba(23,18,15,.08)', color: 'var(--ink)' }} onClick={() => { room.close(); onClose(); }}>Stop using phones</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** The row of player avatars across the top of the host screen, with optional gift counts. */
export function PlayerStrip({ players, activeId, gifts, lastMove, scores }: {
  players: RoomPlayer[];
  activeId?: string | null;
  gifts?: { id: number; holder: string | null }[];
  lastMove?: { giftId: number; from: string | null; to: string | null; id: number } | null;
  scores?: Record<string, number>;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const seen = useRef(lastMove?.id ?? 0);

  // Fly a little gift from one avatar to another.
  useEffect(() => {
    if (!lastMove || lastMove.id === seen.current || !wrap.current) return;
    seen.current = lastMove.id;
    const q = (id: string | null) => wrap.current!.querySelector<HTMLElement>(`[data-pid="${id ?? 'pile'}"]`);
    const a = q(lastMove.from), b = q(lastMove.to);
    if (!a || !b) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'flying-gift';
    el.innerHTML = `<svg viewBox="0 0 100 100">${SVG.gift}</svg><span>${lastMove.giftId}</span>`;
    document.body.appendChild(el);
    const dx = rb.left - ra.left, dy = rb.top - ra.top;
    pop();
    const anim = el.animate([
      { transform: `translate(${ra.left}px, ${ra.top}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${ra.left + dx / 2}px, ${ra.top + dy / 2 - 120}px) scale(1.4) rotate(-12deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${rb.left}px, ${rb.top}px) scale(.8) rotate(6deg)`, opacity: 1 },
    ], { duration: 900, easing: 'cubic-bezier(.3,1.2,.5,1)' });
    anim.onfinish = () => el.remove();
  }, [lastMove]);

  const pile = gifts?.filter((g) => g.holder === null).length ?? 0;
  return (
    <div className="player-strip" ref={wrap} aria-label="Players">
      {gifts && (
        <div className="ps-player pile" data-pid="pile">
          <span className="av"><Character name="gift" mood="still" /></span>
          <b>Pile</b>
          <span className="count">{pile}</span>
        </div>
      )}
      {players.map((p) => {
        const n = gifts?.filter((g) => g.holder === p.id).map((g) => g.id) ?? [];
        return (
          <div key={p.id} className={`ps-player ${p.id === activeId ? 'active' : ''}`} data-pid={p.id}>
            <span className="av"><Character name={p.avatar as SvgName} mood={p.id === activeId ? 'bounce' : 'still'} /></span>
            <b>{p.name}</b>
            {gifts && <span className="count" title={n.map((x) => `#${x}`).join(', ')}>{n.length ? n.map((x) => `#${x}`).join(' ') : '–'}</span>}
            {scores && <span className="count">{scores[p.id] ?? 0}</span>}
          </div>
        );
      })}
    </div>
  );
}
