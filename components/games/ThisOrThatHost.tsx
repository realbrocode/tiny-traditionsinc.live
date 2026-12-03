'use client';
import { useCallback, useEffect, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Countdown } from '../ui/Countdown';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { THIS_OR_THAT } from '@/lib/content';
import { pollReducer, initPoll, totPair, tally, minority, type PollState, type PollAction } from '@/lib/games/poll';
import { studioFor } from '@/lib/studio';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, drumroll, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import { joinNames } from './MostLikelyHost';
import type { SvgName } from '@/lib/svg.generated';

const game = GAME_BY_SLUG['this-or-that'];
const reducer = withHydrate(pollReducer);

export interface ToTView {
  game: 'this-or-that'; phase: PollState['phase']; step: PollState['step']; roundId: number;
  pair: [string, string]; voted: string[]; tally: { this: number; that: number }; minority: 'this' | 'that' | null;
}

export default function ThisOrThatHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('this-or-that', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<PollState, PollAction>('tt:game:this-or-that', reducer,
    (seed, mounted) => initPoll({ kind: 'tot', count: THIS_OR_THAT.length, seed, demoLimit: serverUnlocked ? null : game.demo.limit, ...(mounted ? studioFor('this-or-that') : {}) }), { version: 2 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [counting, setCounting] = useState(false);
  const pair = totPair(st);
  const raw = tally(st);
  const t = { this: raw.this ?? 0, that: raw.that ?? 0 };
  const total = t.this + t.that;
  const share = total ? t.this / total : 0.5;
  const revealed = st.step === 'reveal';
  const mino = revealed ? minority(raw) : null;
  const solo = st.players.length === 0;

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const room = useHostRoom({
    game: 'this-or-that',
    view: { game: 'this-or-that', phase: st.phase, step: st.step, roundId: st.roundId, pair, voted: Object.keys(st.votes), tally: t, minority: mino } satisfies ToTView,
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (voter, action) => { if (action.type === 'vote') dispatch({ type: 'vote', voter, choice: String(action.choice) }); },
  });

  const nVoted = Object.keys(st.votes).length;
  const online = room.roster.filter((p) => p.online).length;
  useEffect(() => { if (nVoted) pop(); }, [nVoted, t.this]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (st.step !== 'vote' || solo || nVoted < Math.max(2, online)) return;
    const tm = setTimeout(() => dispatch({ type: 'reveal' }), 1200);
    return () => clearTimeout(tm);
  }, [nVoted, online, st.step, solo, dispatch]);

  useEffect(() => { if (st.step === 'vote' && st.roundId) say(`${pair[0]}, or ${pair[1]}?`, { interrupt: true }); }, [st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!revealed) return;
    if (total === 0) return;
    bell(CHIME.big); confetti(50);
    const m = minority(raw);
    if (m) say(`Team ${m === 'this' ? pair[0] : pair[1]}, defend your choice!`, { interrupt: true });
    else if (t.this === t.that) say('A perfect tie!', { interrupt: true });
    else say('Unanimous!', { interrupt: true });
  }, [revealed, st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps

  const main = useCallback(() => {
    primeAudio();
    if (st.phase !== 'play' || counting) return;
    if (st.step === 'vote') { if (solo) setCounting(true); else { drumroll(0.8); dispatch({ type: 'reveal' }); } }
    else if (st.step === 'reveal') dispatch({ type: 'next' });
  }, [st.phase, st.step, solo, counting, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.key === 'ArrowRight') { e.preventDefault(); main(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, main]);

  const left = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.shown) : null;
  const sidePlayers = (side: 'this' | 'that') => st.players.filter((p) => st.votes[p.id] === side);
  const minoNames = mino ? sidePlayers(mino).map((p) => p.name) : [];

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => { setCounting(false); dispatch({ type: 'restart', seed: freshSeed(), ...studioFor('this-or-that') }); }}
      lede="Two choices, one living room. Pick a side by standing left or right, or vote on your phone and watch the tug of war."
      nav={<nav className="seg" aria-label="Game"><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      demoNote={left !== null ? `Demo · ${left} rounds left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Tap THIS or THAT on your phone. You can change your mind until the reveal." />}
      phonesOpen={phonesOpen} players={st.players.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'That’s that!', title: <>Great<br />debates!</>,
        lede: 'Families have split over less. Merry Christmas from Pepper and the Tiny Village!',
        cast: ['penguin', 'mug', 'eggnog', 'snowman', 'elf'],
      }}
    >
      {!solo && <PlayerStrip players={st.players} activeId={null} />}
      <div className="tot-stage">
        <span className="tag tot-tag">Round {st.shown}</span>
        <div className={`tot-split ${revealed ? 'revealed' : ''}`} key={st.roundId}>
          {(['this', 'that'] as const).map((side, i) => {
            const n = t[side];
            const win = revealed && n > t[i ? 'this' : 'that'];
            return (
              <div key={side} className={`tot-side ${side} ${win ? 'win' : ''} ${mino === side ? 'mino' : ''}`}>
                <span className="label">{side === 'this' ? 'This' : 'That'}</span>
                <h2>{pair[i]}</h2>
                {!solo && (
                  <div className="who">
                    {sidePlayers(side).map((p) => <span key={p.id} className="av" title={p.name}><Character name={p.avatar as SvgName} mood={win ? 'cheer' : 'still'} /></span>)}
                  </div>
                )}
                {solo && st.step === 'vote' && (
                  <span className="stepper light" aria-label={`Hands for ${pair[i]}`}>
                    <button aria-label={`One fewer for ${pair[i]}`} onClick={() => dispatch({ type: 'bump', choice: side, delta: -1 })}>−</button>
                    <output>{n}</output>
                    <button aria-label={`One more for ${pair[i]}`} onClick={() => { pop(); dispatch({ type: 'bump', choice: side, delta: 1 }); }}>+</button>
                  </span>
                )}
                {(revealed || !solo) && <span className="n">{n}</span>}
              </div>
            );
          })}
          <span className="tot-or" aria-hidden="true">or</span>
        </div>

        <div className="tug" role="img" aria-label={`${t.this} for ${pair[0]}, ${t.that} for ${pair[1]}`}>
          <div className="rope" />
          <div className="knot" style={{ left: `${(1 - share) * 100}%` }}><Character name="penguin" mood={revealed ? 'cheer' : 'bounce'} /></div>
        </div>

        {counting && <Countdown word="PICK A SIDE!" onDone={() => { setCounting(false); }} />}

        <div className="reveal-row">
        {revealed && total > 0 && (
          <div className="tt-card butter verdict pop">
            {mino ? (
              <>
                <span className="tag">Minority report</span>
                <h3>Team {mino === 'this' ? pair[0] : pair[1]}, defend your choice!</h3>
                <p>{minoNames.length ? `${joinNames(minoNames)}: you have 30 seconds to convince everyone.` : 'You have 30 seconds to convince everyone.'}</p>
              </>
            ) : t.this === t.that ? (
              <><h3>A perfect tie!</h3><p>Each side picks a champion for a one-line closing argument.</p></>
            ) : (
              <><h3>Unanimous!</h3><p>Everyone agrees on {t.this ? pair[0] : pair[1]}. A Christmas miracle.</p></>
            )}
          </div>
        )}

        {st.step === 'demo' ? (
          <div className="bg-upsell">
            <p><b>That’s the {st.demoLimit}-round demo!</b> Unlock every matchup with the code in your This or That PDF.</p>
            <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
          </div>
        ) : !counting && (
          <div className="tv-controls">
            {!solo && st.step === 'vote' && <span className="hint">{nVoted}/{st.players.length} voted</span>}
            {solo && st.step === 'vote' && (
              <button className="pill-btn" onClick={() => { primeAudio(); setCounting(true); }}>3-2-1 pick a side!</button>
            )}
            <button className="big-btn" onClick={() => (st.step === 'vote' ? (primeAudio(), dispatch({ type: 'reveal' })) : main())}>
              {st.step === 'vote' ? 'Reveal' : 'Next round'}
            </button>
          </div>
        )}
        </div>
      </div>
    </HostShell>
  );
}
