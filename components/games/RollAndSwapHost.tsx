'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Dice3D } from '../ui/Dice3D';
import { Icon } from '../ui/Icon';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import {
  initRS, rsReducer, RS_ROUNDS, nextRound, demoLeft, pickWild, currentPlayer, type RSState, type RSAction,
} from '@/lib/games/rollAndSwap';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { rattle, bell, CHIME, tick, thump, primeAudio, vibrate, whoosh } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import type { SvgName } from '@/lib/svg.generated';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import { RS_PHONE_VIEW } from '@/lib/games/rollAndSwapPhone';

const game = GAME_BY_SLUG['roll-and-swap'];
const ROUND_CAST: SvgName[] = ['santa', 'penguin', 'gingerbread'];
const ROUND_HOST = ['Santa', 'Pepper', 'Nutmeg'];
const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const reducer = withHydrate(rsReducer);

export function fmtClock(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export default function RollAndSwapHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('roll-and-swap', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<RSState, RSAction>('tt:game:roll-and-swap', reducer, () => initRS({ demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 2 });
  const [rolling, setRolling] = useState(false);
  const [phonesOpen, setPhonesOpen] = useState(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [shownCard, setShownCard] = useState(st.card);
  const [cardKey, setCardKey] = useState(0);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  // ---- phones ----
  const room = useHostRoom({
    game: 'roll-and-swap',
    view: RS_PHONE_VIEW(st, rolling),
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (playerId, action) => {
      if (action.type === 'roll') {
        const cur = currentPlayer(st);
        if (cur && cur.id === playerId) roll(playerId);
      } else if (action.type === 'moveGift' && typeof action.giftId === 'number') {
        const cur = currentPlayer(st);
        if (cur?.id === playerId || st.settings.giftTracker) dispatch({ type: 'moveGift', giftId: action.giftId, to: (action.to as string | null) ?? null });
      }
    },
  });

  // Buzz the phone whose turn it is.
  const turnId = currentPlayer(st)?.id;
  useEffect(() => { if (turnId && st.phase === 'play') room.sendTo(turnId, { kind: 'buzz' }); }, [turnId, st.rollId, st.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- rolling ----
  const roll = useCallback((by?: string) => {
    if (rolling || st.phase !== 'play') return;
    if (st.card?.kind === 'timeup') return;
    if (st.demoLimit !== null && st.rolls >= st.demoLimit) { dispatch({ type: 'roll', face: 1, wildPick: 0 }); return; }
    primeAudio();
    const face = 1 + Math.floor(Math.random() * 6);
    const wildPick = pickWild(st.usedWild, Math.random);
    setRolling(true);
    rattle();
    dispatch({ type: 'roll', face, wildPick, by });
  }, [rolling, st.phase, st.card, st.demoLimit, st.rolls, st.usedWild, dispatch]);

  // Reveal the card after the die lands (1.5 s), not before.
  useEffect(() => {
    if (!st.card) return;
    const isRollCard = st.card.kind === 'rule' || st.card.kind === 'wild';
    if (settle.current) clearTimeout(settle.current);
    const reveal = () => {
      setRolling(false);
      setShownCard(st.card);
      setCardKey((k) => k + 1);
      const c = st.card!;
      if (c.kind === 'rule') {
        bell(c.face === 6 ? CHIME.big : CHIME.small);
        say(c.text);
        if (c.face === 6) confetti(40);
      } else if (c.kind === 'wild') {
        bell(CHIME.wild); confetti(80); whoosh(1);
        say(`Wild card! ${c.card.title}. ${c.card.text}`);
      } else if (c.kind === 'round') {
        const r = RS_ROUNDS[c.round];
        say(`${r.tag}. ${r.name}. ${r.how}`);
      } else if (c.kind === 'timeup') {
        bell(CHIME.timeUp);
        say('Time is up! Stop swapping!');
      }
    };
    if (isRollCard && st.rollId > 0 && rolling) settle.current = setTimeout(reveal, 1500);
    else reveal();
    return () => { if (settle.current) clearTimeout(settle.current); };
  }, [st.card, st.rollId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- timer ----
  useEffect(() => {
    if (!st.timerRunning) return;
    const i = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(i);
  }, [st.timerRunning, dispatch]);
  useEffect(() => {
    if (!st.timerRunning) return;
    if (st.timerLeft <= 10 && st.timerLeft > 0) { tick(true); if (st.timerLeft <= 5) thump(); }
  }, [st.timerLeft, st.timerRunning]);
  // When time is up, move on to the Final Roll after a beat.
  useEffect(() => {
    if (st.card?.kind !== 'timeup') return;
    const t = setTimeout(() => {
      const n = nextRound(st.settings, st.round);
      if (n === null) finish(); else dispatch({ type: 'setRound', round: n });
    }, 4500);
    return () => clearTimeout(t);
  }, [st.card]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(() => {
    dispatch({ type: 'finish' });
    bell(CHIME.end); confetti(220);
    say('Unwrap your gifts! Merry Christmas!');
  }, [dispatch]);

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay')) return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); roll(); }
      else if (e.key === 'ArrowRight') { const n = nextRound(st.settings, st.round); if (n !== null) dispatch({ type: 'setRound', round: n }); }
      else if (e.key === 'ArrowLeft' && st.round > 0) dispatch({ type: 'setRound', round: st.round - 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.round, st.settings, roll, dispatch]);

  const left = demoLeft(st);
  const cur = currentPlayer(st);
  const rnd = RS_ROUNDS[st.round];
  const card = shownCard;
  const phonesActive = st.players.length > 0;

  const nav = (
    <nav className="seg" aria-label="Rounds">
      {RS_ROUNDS.map((r, k) => st.settings.rounds[k] && (
        <button key={k} className={`pill-btn ${k === st.round ? 'on' : ''}`} aria-current={k === st.round ? 'step' : undefined}
          onClick={() => dispatch({ type: 'setRound', round: k })}>
          {k + 1}<span className="hide-sm"> · {r.name}</span>
        </button>
      ))}
      <button className="pill-btn" onClick={finish}>Finish</button>
    </nav>
  );

  const settings = (
    <div>
      <div className="toggle-row">
        <label>Round 2 timer<small>How long The Shuffle lasts</small></label>
        <span className="stepper">
          <button aria-label="Shorter" onClick={() => dispatch({ type: 'settings', patch: { timerSec: Math.max(60, st.settings.timerSec - 30) } })}>−</button>
          <output>{fmtClock(st.settings.timerSec)}</output>
          <button aria-label="Longer" onClick={() => dispatch({ type: 'settings', patch: { timerSec: Math.min(600, st.settings.timerSec + 30) } })}>+</button>
        </span>
      </div>
      {RS_ROUNDS.map((r, k) => (
        <div className="toggle-row" key={k}>
          <label htmlFor={`rs-r${k}`}>Play {r.tag}<small>{r.name}</small></label>
          <input id={`rs-r${k}`} type="checkbox" className="switch" checked={st.settings.rounds[k]}
            onChange={(e) => {
              const rounds = [...st.settings.rounds] as [boolean, boolean, boolean];
              rounds[k] = e.target.checked;
              if (rounds.some(Boolean)) dispatch({ type: 'settings', patch: { rounds } });
            }} />
        </div>
      ))}
      <div className="toggle-row">
        <label htmlFor="rs-wild">Wild cards<small>A 6 in Round 2 flips one of Juniper’s cards</small></label>
        <input id="rs-wild" type="checkbox" className="switch" checked={st.settings.wildCards} onChange={(e) => dispatch({ type: 'settings', patch: { wildCards: e.target.checked } })} />
      </div>
      <div className="toggle-row">
        <label htmlFor="rs-kids">Kids mode<small>No stealing. Gentle swaps only.</small></label>
        <input id="rs-kids" type="checkbox" className="switch" checked={st.settings.kidsMode} onChange={(e) => dispatch({ type: 'settings', patch: { kidsMode: e.target.checked } })} />
      </div>
      <div className="toggle-row">
        <label htmlFor="rs-gifts">Gift tracker<small>With phones: show who holds which gift</small></label>
        <input id="rs-gifts" type="checkbox" className="switch" checked={st.settings.giftTracker} onChange={(e) => dispatch({ type: 'settings', patch: { giftTracker: e.target.checked } })} />
      </div>
    </div>
  );

  return (
    <HostShell
      game={game}
      phase={st.phase}
      unlocked={unlocked}
      onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => { dispatch({ type: 'restart' }); setShownCard({ kind: 'round', round: 0 }); }}
      nav={nav}
      settings={settings}
      lede="Put the gifts in the middle and sit in a circle. Pass one phone or laptop around, or add phones so everyone has a controller. Every roll tells you what happens next."
      demoNote={left !== null ? `Demo · ${left} rolls left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Everyone joins, then takes turns rolling from their own phone." />}
      phonesOpen={phonesOpen}
      onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'That’s a wrap!',
        title: <>Unwrap<br />your gifts!</>,
        lede: 'Whatever is in your hands is yours to keep. Merry Christmas from all of us in the Tiny Village.',
        extra: phonesActive && st.settings.giftTracker && st.gifts.some((g) => g.holder) ? <GiftResults st={st} /> : undefined,
      }}
    >
      {phonesActive && <PlayerStrip players={st.players} activeId={cur?.id} gifts={st.settings.giftTracker ? st.gifts : undefined} lastMove={st.lastMove} />}
      <div className="rs-grid">
        <div className="rs-left">
          {st.round === 1 && (
            <div className={`rs-timer ${st.timerLeft <= 10 ? 'low' : ''}`} role="timer" aria-live="off">
              <span>{fmtClock(st.timerLeft)}</span>
              <button className="pill-btn butter" onClick={() => { primeAudio(); dispatch({ type: 'timer', op: st.timerRunning ? 'pause' : 'start' }); }}>
                {st.timerRunning ? 'Pause' : st.timerLeft < st.settings.timerSec ? 'Resume' : 'Start timer'}
              </button>
              {st.timerLeft < st.settings.timerSec && !st.timerRunning && (
                <button className="pill-btn" onClick={() => dispatch({ type: 'timer', op: 'reset' })} aria-label="Reset timer"><Icon name="restart" size={18} /></button>
              )}
            </div>
          )}
          <Dice3D face={st.face} rollId={st.rollId} />
          {phonesActive && cur ? (
            <>
              <div className="rs-turn" aria-live="polite">
                <span className="rs-turn-av"><Character name={cur.avatar as SvgName} mood="bounce" /></span>
                <span><b>{cur.name}</b>’s turn</span>
              </div>
              <button className="big-btn cream sm" onClick={() => roll(cur.id)} disabled={rolling}>Roll for {cur.name}</button>
            </>
          ) : (
            <>
              <button className="big-btn rs-roll" onClick={() => roll()} disabled={rolling} aria-label="Roll the die">ROLL!</button>
              <div className="hint"><span className="no-touch">Tap the button or press the space bar</span><span className="touch-only">Tap ROLL, then pass the phone on</span></div>
            </>
          )}
        </div>

        <div className="rs-right" aria-live="polite">
          {card && <RuleCard key={cardKey} st={st} card={card} unlocked={unlocked} />}
          {!card && <RuleCard key="r" st={st} card={{ kind: 'round', round: st.round }} unlocked={unlocked} />}
          {card?.kind !== 'demo' && (
            <ol className="rs-list" aria-label={`${rnd.tag} rules`}>
              {rnd.rules.map((t, k) => (
                <li key={k} className={st.hits[st.round].includes(k + 1) ? 'hit' : ''}>
                  <b>{k + 1}</b>{st.round === 1 && k === 5 && st.settings.wildCards ? 'Draw a wild card.' : t}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </HostShell>
  );
}

function RuleCard({ st, card, unlocked }: { st: RSState; card: NonNullable<RSState['card']>; unlocked: boolean }) {
  const by = (card.kind === 'rule' || card.kind === 'wild') && card.by ? st.players.find((p) => p.id === card.by)?.name : undefined;
  if (card.kind === 'demo') {
    return (
      <div className="tt-card peek pop rs-card">
        <div className="peeker"><Character name="snowman" mood="hop" /></div>
        <span className="tag">Flurry says</span>
        <h2>That’s the free demo!</h2>
        <p>You’ve had {st.demoLimit} rolls. Unlock the full game with the code in your Roll &amp; Swap PDF, or get it on Etsy.</p>
        <div className="row-gap rs-demo-actions">
          <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
          {!unlocked && <span className="fine">Already have it? Open the menu and enter your code.</span>}
        </div>
      </div>
    );
  }
  if (card.kind === 'timeup') {
    return (
      <div className="tt-card peek pop rs-card">
        <div className="peeker"><Character name="penguin" mood="gasp" /></div>
        <span className="tag">Time is up!</span>
        <h2>Stop swapping!</h2>
        <p>The Shuffle is over. Hold on to what you have. Time for the Final Roll.</p>
        <div className="num">!</div>
      </div>
    );
  }
  if (card.kind === 'wild') {
    return (
      <div className="tt-card butter peek pop rs-card rs-wild">
        <div className="peeker"><Character name="elf" mood="cheer" /></div>
        <span className="tag">Wild card! · Juniper says</span>
        <h2>{card.card.title}</h2>
        <p>{card.card.text}</p>
        <div className="num ink">6</div>
      </div>
    );
  }
  if (card.kind === 'rule') {
    const r = RS_ROUNDS[card.round];
    return (
      <div className="tt-card peek pop rs-card">
        <div className="peeker"><Character name={ROUND_CAST[card.round]} mood="hop" /></div>
        <span className="tag">{r.tag} · {by ? `${by} rolled` : 'you rolled'} {card.face}</span>
        <h2>{WORDS[card.face - 1]}!</h2>
        <p>{card.text}</p>
        <div className="num">{card.face}</div>
      </div>
    );
  }
  const r = RS_ROUNDS[card.round];
  return (
    <div className="tt-card peek pop rs-card">
      <div className="peeker"><Character name={ROUND_CAST[card.round]} mood="hop" /></div>
      <span className="tag">{r.tag} · {ROUND_HOST[card.round]} hosts</span>
      <h2>{r.name}</h2>
      <p>{r.how}</p>
      <div className="num">{card.round + 1}</div>
    </div>
  );
}

function GiftResults({ st }: { st: RSState }) {
  return (
    <ul className="gift-results">
      {st.players.map((p) => {
        const mine = st.gifts.filter((g) => g.holder === p.id).map((g) => g.id);
        return (
          <li key={p.id}>
            <span className="av"><Character name={p.avatar as SvgName} mood="still" /></span>
            <b>{p.name}</b>
            <span>{mine.length ? mine.map((id) => `#${id}`).join(', ') : 'no gift'}</span>
          </li>
        );
      })}
    </ul>
  );
}
