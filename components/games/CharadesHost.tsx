'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { RingTimer } from '../ui/RingTimer';
import { Podium } from '../ui/Podium';
import { TeamBoard } from '../ui/TeamBoard';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { charadesReducer, initCharades, promptText, actorOf, LEVELS, POINTS, type CharadesState, type CharadesAction, type Level } from '@/lib/games/charades';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { useCountdown } from '@/lib/useClock';
import { bell, CHIME, tick, thump, ding, boop, fanfare, primeAudio, whoosh } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { freshSeed } from '@/lib/rng';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';

const game = GAME_BY_SLUG.charades;
const reducer = withHydrate(charadesReducer);
const TEAM_ART: SvgName[] = ['elf', 'snowman', 'gingerbread', 'penguin'];

export interface CharadesView {
  game: 'charades'; phase: CharadesState['phase']; step: CharadesState['step']; turnId: number;
  actorId: string | null; team: string; level: Level; got: number; skipped: number; points: number;
}

export default function CharadesHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('charades', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<CharadesState, CharadesAction>('tt:game:charades', reducer, (seed) => initCharades({ seed, demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  const [forehead, setForehead] = useState(false);
  const solo = st.players.length === 0;
  const actor = actorOf(st);
  const text = promptText(st);
  const acting = st.phase === 'play' && st.step === 'act';
  const left = useCountdown(st.startedAt, st.timerSec, acting);
  const whole = Math.ceil(left);
  const team = st.teams[st.team];

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const latest = useRef(st);
  latest.current = st;
  const room = useHostRoom({
    game: 'charades',
    view: {
      game: 'charades', phase: st.phase, step: st.step, turnId: st.turnId, actorId: actor?.id ?? null, team: team.name, level: st.level,
      got: st.got.length, skipped: st.skipped.length, points: st.got.length * POINTS[st.level],
    } satisfies CharadesView,
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (playerId, action) => {
      if (playerId !== actorOf(latest.current)?.id) return; // only the actor can score
      if (action.type === 'got') dispatch({ type: 'got' });
      else if (action.type === 'skip') dispatch({ type: 'skip' });
    },
  });
  // The secret prompt goes only to the actor's phone (re-sent in case they reconnect).
  useEffect(() => {
    if (!actor || !acting || !text) return;
    const send = () => room.sendTo(actor.id, { kind: 'prompt', text, level: st.level, points: POINTS[st.level] });
    send();
    const i = setInterval(send, 4000);
    return () => clearInterval(i);
  }, [actor?.id, acting, text]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!acting) return;
    if (whole === 0) { bell(CHIME.timeUp); say('Time!', { force: true, interrupt: true }); dispatch({ type: 'timeUp' }); }
    else if (whole <= 10) { if (whole <= 3) thump(); else tick(); }
  }, [whole, acting, dispatch]);

  const prevGot = useRef(st.got.length);
  useEffect(() => {
    if (st.got.length > prevGot.current) { ding(); confetti(40); }
    prevGot.current = st.got.length;
  }, [st.got.length]);
  useEffect(() => { setPeek(false); }, [text]);
  useEffect(() => { if (st.phase === 'end') { fanfare(); confetti(220); } }, [st.phase]);
  useEffect(() => { if (st.step === 'pick' && st.phase === 'play') say(`${team.name}, you're up!`); }, [st.team, st.step]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((level: Level) => { primeAudio(); bell(CHIME.start); dispatch({ type: 'go', level, at: Date.now() }); }, [dispatch]);
  const got = useCallback(() => dispatch({ type: 'got' }), [dispatch]);
  const skip = useCallback(() => { whoosh(-1); dispatch({ type: 'skip' }); }, [dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (st.step === 'act' && solo) {
        if (e.code === 'Space' || e.key === 'ArrowRight') { e.preventDefault(); got(); }
        else if (e.key === 'ArrowLeft' || e.key === 's') skip();
      } else if (st.step === 'pick' && /^[123]$/.test(e.key)) go(LEVELS[Number(e.key) - 1]);
      else if (st.step === 'result' && (e.code === 'Space' || e.key === 'ArrowRight')) { e.preventDefault(); dispatch({ type: 'nextTeam' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.step, solo, got, skip, go, dispatch]);

  const demoLeft = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.shown) : null;
  const ranked = st.teams.map((t, i) => ({ id: String(i), name: t.name, avatar: TEAM_ART[i], score: t.score })).sort((a, b) => b.score - a.score);

  const settings = (
    <>
      <div className="toggle-row">
        <label>Turn length<small>How long each actor gets</small></label>
        <span className="seg light">
          {[30, 60, 90, 120].map((s) => <button key={s} className={`pill-btn ${st.timerSec === s ? 'on' : ''}`} onClick={() => dispatch({ type: 'timerSec', sec: s })}>{s}s</button>)}
        </span>
      </div>
      <div className="toggle-row">
        <label>Teams<small>Two to four teams</small></label>
        <span className="stepper">
          <button aria-label="Fewer teams" onClick={() => dispatch({ type: 'teams', count: st.teams.length - 1 })}>−</button>
          <output>{st.teams.length}</output>
          <button aria-label="More teams" onClick={() => dispatch({ type: 'teams', count: st.teams.length + 1 })}>+</button>
        </span>
      </div>
    </>
  );

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart', seed: freshSeed() })}
      lede="Juniper the elf keeps time and score. Act it out, no words allowed! With phones, the secret prompt shows only on the actor’s phone."
      nav={<nav className="seg" aria-label="Game"><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      settings={settings}
      demoNote={demoLeft !== null ? `Demo · ${demoLeft} prompts left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Players take turns acting. The actor’s phone shows the secret prompt." />}
      phonesOpen={phonesOpen} players={st.players.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Curtain call', title: <>Take a<br />bow!</>,
        lede: ranked[0] ? `${ranked[0].name} wins with ${ranked[0].score} points! Merry Christmas from Juniper and the Tiny Village.` : 'Thanks for playing!',
        extra: <Podium entries={ranked} />, winners: ranked.filter((r) => r.score > 0).map((r) => r.name), cast: ['elf', 'snowman', 'santa', 'penguin', 'gingerbread'],
      }}
    >
      {!solo && <PlayerStrip players={st.players} activeId={acting || st.step === 'pick' ? actor?.id ?? null : null} />}
      <div className="tv-grid with-side">
        <section className="tv-main ch-main" aria-live="polite">
          {st.step === 'pick' && (
            <div className="tt-card peek ch-card pop" key={`pick-${st.team}-${st.turnId}`}>
              <div className="peeker"><Character name="elf" mood="hop" moodKey={st.team} /></div>
              <span className="tag">{team.name} · your turn</span>
              <h2>{actor ? `${actor.name}, you’re acting!` : 'Who’s acting?'}</h2>
              <p>{actor ? `Grab your phone, ${actor.name}: the secret prompt shows there. Pick a level:` : 'The actor peeks at the prompt. Everyone else, eyes on the actor! Pick a level:'}</p>
              <div className="ch-levels">
                {LEVELS.map((l, i) => (
                  <button key={l} className={`big-btn sm ${['pine', '', 'butter'][i]}`} onClick={() => go(l)}>
                    {l} <small>{POINTS[l]} pt{POINTS[l] > 1 ? 's' : ''}</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          {st.step === 'act' && (
            <>
              <div className="ch-status">
                <RingTimer left={left} total={st.timerSec} />
                <div><span className="tag light">{team.name} · {st.level} · {POINTS[st.level]} pt{POINTS[st.level] > 1 ? 's' : ''} each</span>
                  <b>{st.got.length} got · {st.skipped.length} skipped</b></div>
              </div>
              {solo ? (
                <div className={`tt-card ch-prompt ${peek ? 'open' : ''}`} key={text}>
                  {peek ? <h2>{text}</h2> : <h2 className="covered">Actor only!</h2>}
                  <button className="pill-btn peek-btn" onMouseDown={() => setPeek(true)} onMouseUp={() => setPeek(false)} onMouseLeave={() => setPeek(false)}
                    onTouchStart={() => setPeek(true)} onTouchEnd={() => setPeek(false)} onKeyDown={(e) => { if (e.key === 'Enter') setPeek((p) => !p); }}>
                    {peek ? 'Let go to hide' : 'Press and hold to peek'}
                  </button>
                </div>
              ) : (
                <div className="tt-card ch-prompt">
                  <span className="ch-actor"><Character name={(actor?.avatar ?? 'elf') as SvgName} mood="bounce" /></span>
                  <h2 className="covered">{actor?.name} is acting!</h2>
                  <p>The prompt is on {actor?.name}’s phone. Shout your guesses!</p>
                </div>
              )}
              {solo && (
                <div className="tv-controls">
                  <button className="big-btn cream sm" onClick={skip}>Skip</button>
                  <button className="big-btn pine" onClick={got}>Got it!</button>
                  <button className="pill-btn" onClick={() => setForehead(true)}>Forehead mode</button>
                </div>
              )}
            </>
          )}

          {st.step === 'result' && (
            <div className="tt-card butter peek verdict pop">
              <div className="peeker"><Character name="elf" mood="cheer" /></div>
              <span className="tag">Time!</span>
              <h3>{team.name} got {st.got.length} · +{st.got.length * POINTS[st.level]} points</h3>
              {st.got.length > 0 && <p>{st.got.join(' · ')}</p>}
              {st.skipped.length > 0 && <p className="fine">Skipped: {st.skipped.join(' · ')}</p>}
              <div className="tv-controls"><button className="big-btn" autoFocus onClick={() => dispatch({ type: 'nextTeam' })}>Next team</button></div>
            </div>
          )}

          {st.step === 'demo' && (
            <div className="bg-upsell">
              <p><b>That’s the {st.demoLimit}-prompt demo!</b> Unlock all 48 prompts with the code in your Charades PDF.</p>
              <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
            </div>
          )}
        </section>

        <TeamBoard teams={st.teams} active={st.team} onName={(t, name) => dispatch({ type: 'teamName', team: t, name })} onScore={(t, delta) => dispatch({ type: 'adjust', team: t, delta })} />
      </div>

      {forehead && acting && text && <Forehead text={text} left={whole} onGot={got} onSkip={skip} onClose={() => setForehead(false)} />}
    </HostShell>
  );
}

/**
 * Heads-up style: the phone is held to the forehead facing the room. Tilt down = got it, tilt up = pass.
 * Falls back to big tap targets when motion isn't available.
 */
function Forehead({ text, left, onGot, onSkip, onClose }: { text: string; left: number; onGot: () => void; onSkip: () => void; onClose: () => void }) {
  const [flash, setFlash] = useState<null | 'got' | 'skip'>(null);
  const [motion, setMotion] = useState<'off' | 'on' | 'denied'>('off');
  const base = useRef<number | null>(null);
  const armed = useRef(true);
  const fire = useCallback((k: 'got' | 'skip') => {
    setFlash(k); if (k === 'got') onGot(); else onSkip();
    setTimeout(() => setFlash(null), 700);
  }, [onGot, onSkip]);

  useEffect(() => {
    if (motion !== 'on') return;
    const onTilt = (e: DeviceOrientationEvent) => {
      // In landscape the forward/back tilt shows up on gamma; in portrait on beta.
      const landscape = Math.abs((screen.orientation?.angle ?? 0) % 180) === 90;
      const v = landscape ? e.gamma : e.beta;
      if (v === null || v === undefined) return;
      if (base.current === null) { base.current = v; return; }
      const d = v - base.current;
      if (Math.abs(d) < 15) { armed.current = true; return; }
      if (!armed.current || Math.abs(d) < 40) return;
      armed.current = false;
      fire(d > 0 ? 'skip' : 'got');
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, [motion, fire]);

  const enable = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    try {
      if (DOE?.requestPermission) setMotion((await DOE.requestPermission()) === 'granted' ? 'on' : 'denied');
      else setMotion('on');
    } catch { setMotion('denied'); }
    try { await document.documentElement.requestFullscreen?.(); } catch { /* fine */ }
  };

  return createPortal(
    <div className={`overlay forehead ${flash ?? ''}`} role="dialog" aria-modal="true" aria-label="Forehead mode">
      <button className="close" aria-label="Close forehead mode" onClick={onClose}>×</button>
      <span className="fh-time">{left}</span>
      <h1>{flash === 'got' ? 'Got it!' : flash === 'skip' ? 'Pass!' : text}</h1>
      {motion === 'off' && <button className="big-btn sm butter" onClick={enable}>Use tilt (phone)</button>}
      <p className="fine">{motion === 'on' ? 'Tilt down for got it, up to pass.' : 'Tap the left side to pass, the right side for got it.'}</p>
      <div className="fh-taps">
        <button aria-label="Pass" onClick={() => fire('skip')} />
        <button aria-label="Got it" onClick={() => fire('got')} />
      </div>
    </div>,
    document.body,
  );
}
