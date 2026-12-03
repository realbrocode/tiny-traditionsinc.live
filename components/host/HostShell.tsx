'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '../ui/Logo';
import { Icon } from '../ui/Icon';
import { Character } from '../cast/Character';
import { getSettings, setSettings, useSettings } from '@/lib/settings';
import { primeAudio, bell, CHIME } from '@/lib/audio';
import { say, stopSpeaking } from '@/lib/speech';
import { ETSY_SHOP_URL, type GameMeta } from '@/lib/games/registry';
import { CAST } from '@/lib/cast';
import type { SvgName } from '@/lib/svg.generated';
import { UnlockForm } from './UnlockForm';
import { AWARDS, setAwardHints } from '@/lib/studio';
import { sendPlay } from '@/lib/analytics';

export interface ShellProps {
  game: GameMeta;
  phase: 'intro' | 'play' | 'end';
  unlocked: boolean;
  onRedeem: (code: string) => Promise<{ ok: boolean; error?: string; forThisGame?: boolean }>;
  onStart: () => void;
  onRestart: () => void;
  /** Center of the header, e.g. round tabs. */
  nav?: ReactNode;
  /** Shown in the menu under "Settings". */
  settings?: ReactNode;
  /** Shown on the intro screen under the steps (e.g. a mode picker). */
  introExtra?: ReactNode;
  /** Replaces the default intro lede. */
  lede?: string;
  /** `winners`: names, best first. They pre-fill the certificate maker. */
  end?: { sticker: string; title: ReactNode; lede: string; extra?: ReactNode; cast?: SvgName[]; winners?: string[] };
  /** "Add phones" panel content. Omit to hide the button. */
  phones?: ReactNode;
  phonesOpen?: boolean;
  onPhonesOpen?: (open: boolean) => void;
  demoNote?: string | null;
  /** Phone players in the room right now (for anonymous play counts). */
  players?: number;
  children: ReactNode;
}

const INTRO_CAST: SvgName[] = ['penguin', 'santa', 'snowman', 'gingerbread', 'elf'];

export function HostShell(p: ShellProps) {
  const { sound, voice } = useSettings();
  const [menu, setMenu] = useState<null | 'menu' | 'unlock'>(null);
  const phonesOpen = p.phonesOpen ?? false;

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'f' || e.key === 'F') fullscreen();
      else if (e.key === 'm' || e.key === 'M') setSettings({ sound: !getSettings().sound });
      else if (e.key === 'Escape') { setMenu(null); p.onPhonesOpen?.(false); }
      else if ((e.code === 'Space' || e.key === 'Enter') && p.phase === 'intro' && !menu) { e.preventDefault(); start(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function start() {
    primeAudio();
    bell(CHIME.start);
    p.onStart();
  }

  // Anonymous analytics: one record per game, sent at the end or when the tab goes away.
  const session = useRef<{ startedAt: number; players: number } | null>(null);
  useEffect(() => {
    if (p.phase === 'play' && !session.current) session.current = { startedAt: Date.now(), players: 0 };
    if (session.current) session.current.players = Math.max(session.current.players, p.players ?? 0);
    const flush = () => {
      if (!session.current) return;
      sendPlay({ game: p.game.slug, players: session.current.players, unlocked: p.unlocked, startedAt: session.current.startedAt });
      session.current = null;
    };
    if (p.phase === 'end') flush();
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [p.phase, p.players, p.unlocked, p.game.slug]);

  const host = CAST[p.game.host];

  return (
    <div className="host">
      <header className="host-header">
        <Logo />
        <div className="host-nav">{p.phase !== 'intro' && p.nav}</div>
        <div className="tools">
          {!p.unlocked && p.demoNote && (
            <button className="demo-chip" onClick={() => setMenu('unlock')} title="Unlock the full game">
              <Icon name="lock" size={16} /> {p.demoNote}
            </button>
          )}
          {p.phones !== undefined && (
            <button className="tool-btn" aria-pressed={phonesOpen} title="Add phones" aria-label="Add phones" onClick={() => p.onPhonesOpen?.(!phonesOpen)}>
              <Icon name="phone" />
            </button>
          )}
          <button className="tool-btn" aria-pressed={!sound} title={sound ? 'Mute (M)' : 'Unmute (M)'} aria-label={sound ? 'Mute sound' : 'Turn sound on'}
            onClick={() => { primeAudio(); setSettings({ sound: !sound }); if (sound) stopSpeaking(); }}>
            <Icon name={sound ? 'sound' : 'mute'} />
          </button>
          <button className="tool-btn hide-sm" aria-pressed={voice} title="Read cards aloud" aria-label="Read cards aloud"
            onClick={() => { setSettings({ voice: !voice }); if (!voice) say('Okay! I will read the cards out loud.', { force: true }); else stopSpeaking(); }}>
            <Icon name="voice" />
          </button>
          <button className="tool-btn hide-sm" title="Full screen (F)" aria-label="Full screen" onClick={fullscreen}><Icon name="fullscreen" /></button>
          <button className="tool-btn" title="Menu" aria-label="Menu: rules, settings, restart" onClick={() => setMenu('menu')}><Icon name="menu" /></button>
        </div>
      </header>

      <main className="host-main">{p.children}</main>

      {p.phase === 'intro' && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="intro-title">
          <span className="sticker">Tiny Traditions · {p.game.product}</span>
          <h1 id="intro-title">{p.game.title}<br />LIVE</h1>
          <p className="lede">{p.lede ?? p.game.tagline}</p>
          <div className="steps">
            {p.game.howTo.map((t, i) => <div key={i}><b>{i + 1}</b>{t}</div>)}
          </div>
          {p.introExtra}
          <button className="big-btn" onClick={start} autoFocus>Start the party</button>
          {!p.unlocked && (
            <p className="intro-demo">
              Free demo: {p.game.demo.limit} {p.game.demo.unit}.{' '}
              <button className="linkish" onClick={() => setMenu('unlock')}>Have a code?</button>
            </p>
          )}
          <div className="cast-row">
            {INTRO_CAST.map((n) => <div key={n}><Character name={n} mood="still" /></div>)}
          </div>
        </div>
      )}

      {p.phase === 'end' && p.end && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="end-title">
          <span className="sticker">{p.end.sticker}</span>
          <h1 id="end-title">{p.end.title}</h1>
          <p className="lede">{p.end.lede}</p>
          {p.end.extra}
          <div className="row-gap">
            <button className="big-btn" onClick={p.onRestart} autoFocus>Play again</button>
            <a className="big-btn butter sm" href={`/create/${p.game.slug}#certificates`}
              onClick={() => setAwardHints(p.game.slug, (p.end?.winners ?? []).slice(0, AWARDS[p.game.slug].length).map((name, i) => ({ name, award: AWARDS[p.game.slug][i] })))}>
              Make certificates
            </a>
            <a className="big-btn cream sm" href="/">More games</a>
          </div>
          <div className="cast-row">
            {(p.end.cast ?? ['snowman', 'santa', 'penguin', 'gingerbread', 'elf']).map((n) => <div key={n}><Character name={n} mood="still" /></div>)}
          </div>
        </div>
      )}

      {phonesOpen && p.phones}

      {menu === 'menu' && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.target === e.currentTarget && setMenu(null)}>
          <div className="sheet">
            <button className="close" aria-label="Close menu" onClick={() => setMenu(null)}><Icon name="close" /></button>
            <h2>{p.game.title} LIVE</h2>
            <div className="row">
              <button className="big-btn sm" onClick={() => setMenu(null)}><Icon name="play" size={22} /> Resume</button>
              <button className="big-btn sm butter" onClick={() => { setMenu(null); p.onRestart(); }}><Icon name="restart" size={22} /> Restart</button>
              <a className="big-btn sm cream" href="/">All games</a>
            </div>
            <h3>How to play</h3>
            <ol>{p.game.howTo.map((t, i) => <li key={i}>{t}</li>)}</ol>
            {p.settings && (<><h3>Settings</h3>{p.settings}</>)}
            <h3>Keyboard</h3>
            <p><kbd>Space</kbd> main action · <kbd>F</kbd> full screen · <kbd>M</kbd> mute · <kbd>Esc</kbd> close</p>
            {!p.unlocked && (<><h3>Full game</h3><UnlockForm game={p.game} onRedeem={p.onRedeem} onDone={() => setMenu(null)} /></>)}
            <p className="fine">Hosted by {host.name} the {host.species}. Only first names are stored for phone rooms, and rooms are deleted after 12 hours.</p>
          </div>
        </div>
      )}

      {menu === 'unlock' && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Unlock the full game" onClick={(e) => e.target === e.currentTarget && setMenu(null)}>
          <div className="sheet">
            <button className="close" aria-label="Close" onClick={() => setMenu(null)}><Icon name="close" /></button>
            <h2>Unlock {p.game.title} LIVE</h2>
            <p>Your code is printed on the first page of the PDF, next to the QR code. It looks like <b>ABCD-1234</b>.</p>
            <UnlockForm game={p.game} onRedeem={p.onRedeem} onDone={() => setMenu(null)} />
            <p className="fine">No code yet? <a href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get the printable on Etsy</a> and the LIVE version comes with it.</p>
          </div>
        </div>
      )}
    </div>
  );
}

