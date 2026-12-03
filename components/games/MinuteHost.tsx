'use client';
import { useCallback, useEffect, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Podium } from '../ui/Podium';
import { Icon } from '../ui/Icon';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { MINUTE_CHALLENGES } from '@/lib/content';
import { minuteReducer, initMinute, current, supplyList, totals, MAX_TEAMS, type MinuteState, type MinuteAction } from '@/lib/games/minute';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, tick, thump, fanfare, primeAudio } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { fmtClock } from '@/lib/useClock';
import type { SvgName } from '@/lib/svg.generated';
import '@/app/hunt-minute.css';

const game = GAME_BY_SLUG['minute-challenges'];
const reducer = withHydrate(minuteReducer);
const AVS: SvgName[] = ['elf', 'santa', 'snowman', 'penguin', 'gingerbread', 'reindeer', 'star', 'cookie'];

export default function MinuteHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('minute-challenges', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<MinuteState, MinuteAction>('tt:game:minute-challenges', reducer, () => initMinute({ demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 2 });
  const [name, setName] = useState('');
  const [spin, setSpin] = useState<number | null>(null); // challenge shown while the spinner runs
  const ch = current(st);

  // Random game: flick through the titles, slow down, land on one that hasn't been played.
  const spinRandom = useCallback(() => {
    primeAudio();
    if (spin !== null) return;
    const played = new Set(st.step === 'lineup' ? [] : st.lineup.slice(0, st.step === 'score' ? st.pos + 1 : st.pos));
    const pool = MINUTE_CHALLENGES.map((_, i) => i).filter((i) => !played.has(i));
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    let k = 0, delay = 60;
    const step = () => {
      k++;
      if (delay > 320) { setSpin(null); bell(CHIME.big); dispatch({ type: 'random', challenge: pick }); return; }
      setSpin(k % MINUTE_CHALLENGES.length === pick ? (pick + 1) % MINUTE_CHALLENGES.length : Math.floor(Math.random() * MINUTE_CHALLENGES.length));
      tick(); delay *= 1.12;
      setTimeout(step, delay);
    };
    step();
  }, [spin, st.step, st.lineup, st.pos, dispatch]);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  // The clock.
  useEffect(() => {
    if (st.step !== 'run' || !st.running) return;
    const i = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(i);
  }, [st.step, st.running, dispatch]);
  useEffect(() => {
    if (st.step !== 'run' || !st.running) return;
    if (st.left <= 10 && st.left > 0) { thump(); if (st.left <= 3) tick(true); }
    if (st.left === 10) say('Ten seconds!', { interrupt: true });
  }, [st.left, st.step, st.running]);
  useEffect(() => { if (st.step === 'score' && st.left === 0) { bell(CHIME.timeUp); say('Time’s up!', { force: true, interrupt: true }); } }, [st.step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.step === 'card' && st.phase === 'play') say(`Next challenge: ${ch.name}!`); }, [st.pos, st.step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end') { fanfare(); confetti(220); } }, [st.phase]);

  const main = useCallback(() => {
    primeAudio();
    if (st.phase !== 'play') return;
    if (st.step === 'card') { bell(CHIME.start); dispatch({ type: 'go' }); }
    else if (st.step === 'run') dispatch({ type: st.running ? 'pause' : 'go' });
    else if (st.step === 'score') dispatch({ type: 'next' });
  }, [st.phase, st.step, st.running, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); main(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, main]);

  const board = totals(st);
  const demoLeft = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.played) : null;
  const row = st.scores[st.lineup[st.pos]] ?? {};

  const nav = st.step !== 'lineup' ? (
    <nav className="seg" aria-label="Lineup">
      <button className="pill-btn" onClick={() => dispatch({ type: 'editLineup' })}>Lineup</button>
      <span className="pill-btn on" aria-current="step">{st.pos + 1} of {st.lineup.length}</span>
      <button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button>
    </nav>
  ) : null;

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart' })}
      lede="Pepper runs the clock. Pick tonight’s challenges, grab the supplies, and see who can do the most in sixty seconds."
      nav={nav}
      demoNote={demoLeft !== null ? `Demo · ${demoLeft} challenges left` : null}
      end={{
        sticker: 'Final whistle', title: <>Champion<br />of the minute!</>,
        lede: board[0] ? `${board[0].name} wins with ${board[0].total} points! Merry Christmas from Pepper.` : 'What a frantic, festive night. Merry Christmas from Pepper!',
        winners: board.filter((c) => c.total > 0).map((c) => c.name),
        extra: <Podium entries={board.map((c, i) => ({ id: c.id, name: c.name, avatar: AVS[i % AVS.length], score: c.total }))} />,
        cast: ['penguin', 'candycane', 'cookie', 'santa', 'elf'],
      }}
    >
      <div className="mc-arcade">
      {spin !== null && (
        <div className="mc-spin" role="status" aria-live="polite">
          <span className="mc-spin-label">Random game…</span>
          <b key={spin}>{MINUTE_CHALLENGES[spin].name}</b>
        </div>
      )}
      {st.step === 'lineup' && (
        <div className="mc-lineup">
          <section className="mc-pick" aria-label="Pick tonight’s challenges">
            <div className="mc-head">
              <h2>Tonight’s lineup</h2>
              <button className="big-btn sm butter mc-spin-btn" onClick={spinRandom} disabled={spin !== null}>Random game</button>
            </div>
            <p className="hint">Tap to add or remove. Use the arrows to change the order. Or spin and play a surprise!</p>
            <ol className="mc-grid">
              {MINUTE_CHALLENGES.map((c, i) => {
                const at = st.lineup.indexOf(i);
                return (
                  <li key={c.name} className={at >= 0 ? 'on' : ''}>
                    <button className="mc-toggle" aria-pressed={at >= 0} onClick={() => dispatch({ type: 'toggle', challenge: i })}>
                      <span className="mc-no">{at >= 0 ? at + 1 : '+'}</span>
                      <b>{c.name}</b>
                      <small>{c.supplies}</small>
                    </button>
                    {at >= 0 && (
                      <span className="mc-move">
                        <button aria-label={`Move ${c.name} earlier`} onClick={() => dispatch({ type: 'move', challenge: i, dir: -1 })}><Icon name="back" size={14} /></button>
                        <button aria-label={`Move ${c.name} later`} onClick={() => dispatch({ type: 'move', challenge: i, dir: 1 })}><Icon name="next" size={14} /></button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
          <aside className="teams mc-players" aria-label="Teams">
            <h3>Teams <small>(up to {MAX_TEAMS})</small></h3>
            <form className="mc-add" onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'addContestant', name }); setName(''); }}>
              <label className="sr-only" htmlFor="mc-name">Team name</label>
              <input id="mc-name" value={name} maxLength={16} placeholder={st.contestants.length >= MAX_TEAMS ? 'Four teams is the max' : 'Team name, e.g. Elves'} disabled={st.contestants.length >= MAX_TEAMS} onChange={(e) => setName(e.target.value)} />
              <button className="big-btn sm pine" type="submit" disabled={!name.trim() || st.contestants.length >= MAX_TEAMS}>Add</button>
            </form>
            <ul>
              {st.contestants.map((c, i) => (
                <li key={c.id}><span className="av"><Character name={AVS[i % AVS.length]} mood="still" /></span><b>{c.name}</b>
                  <button className="kick" aria-label={`Remove ${c.name}`} onClick={() => dispatch({ type: 'removeContestant', id: c.id })}><Icon name="close" size={14} /></button></li>
              ))}
            </ul>
            {!st.contestants.length && <p className="fine">Add teams to keep score. Or skip it and just play!</p>}
            <button className="big-btn" disabled={!st.lineup.length} onClick={() => { primeAudio(); dispatch({ type: 'lineupDone' }); }}>Start the lineup</button>
          </aside>
        </div>
      )}

      {st.step !== 'lineup' && (
        <div className={`tv-grid ${st.contestants.length ? 'with-side' : ''}`}>
          <section className="tv-main">
            {(st.step === 'card' || st.step === 'demo') && (
              <div className="tt-card peek mc-card pop" key={st.pos}>
                <div className="peeker"><Character name="penguin" mood="hop" moodKey={st.pos} /></div>
                <span className="tag">Challenge {st.pos + 1} of {st.lineup.length}</span>
                <h2>{ch.name}</h2>
                <div className="mc-body">
                  <div className="mc-need"><h3>You need</h3><ul>{supplyList(ch.supplies).map((s) => <li key={s}>{s}</li>)}</ul></div>
                  <p>{ch.how}</p>
                </div>
              </div>
            )}

            {st.step === 'run' && (
              <div className={`mc-clock ${st.left <= 10 ? 'low' : ''}`} role="timer" aria-label={`${st.left} seconds left`}>
                <span className="tag light">{ch.name}</span>
                <div className="mc-watch">
                  <span className="mc-crown" aria-hidden="true" />
                  <svg viewBox="0 0 200 200" aria-hidden="true">
                    <circle cx="100" cy="100" r="88" className="mc-ring-bg" />
                    <circle cx="100" cy="100" r="88" className="mc-ring" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - (st.left / st.timerSec) * 100} />
                  </svg>
                  <b key={st.left <= 10 ? st.left : 'x'}>{st.left > 59 ? fmtClock(st.left) : st.left}</b>
                </div>
              </div>
            )}

            {st.step === 'score' && (
              <div className="tt-card mc-card pop">
                <span className="tag">Time! · {ch.name}</span>
                <h2>How did each team do?</h2>
                {st.contestants.length ? (
                  <div className="mc-scores">
                    {st.contestants.map((c, i) => (
                      <div key={c.id} className="mc-score">
                        <span className="av"><Character name={AVS[i % AVS.length]} mood="still" /></span>
                        <label htmlFor={`mc-s-${c.id}`}>{c.name}</label>
                        <span className="stepper">
                          <button aria-label={`${c.name} minus one`} onClick={() => dispatch({ type: 'score', id: c.id, points: (row[c.id] ?? 0) - 1 })}>−</button>
                          <input id={`mc-s-${c.id}`} inputMode="numeric" value={row[c.id] ?? 0} onChange={(e) => dispatch({ type: 'score', id: c.id, points: Number(e.target.value.replace(/\D/g, '')) })} />
                          <button aria-label={`${c.name} plus one`} onClick={() => dispatch({ type: 'score', id: c.id, points: (row[c.id] ?? 0) + 1 })}>+</button>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : <p>Count it up, crown a winner, and on to the next one!</p>}
              </div>
            )}

            {st.step === 'demo' ? (
              <div className="bg-upsell">
                <p><b>That’s the {st.demoLimit}-challenge demo!</b> Unlock all {MINUTE_CHALLENGES.length} games with the code in your 60 Second Challenges PDF.</p>
                <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
              </div>
            ) : (
              <div className="tv-controls">
                {st.step === 'run' && <button className="big-btn cream sm" onClick={() => dispatch({ type: 'stop' })}>Stop</button>}
                {(st.step === 'card' || st.step === 'score') && <button className="big-btn sm butter" onClick={spinRandom} disabled={spin !== null}>Random game</button>}
                <button className="big-btn" onClick={main}>
                  {st.step === 'card' ? 'Start 60 seconds' : st.step === 'run' ? (st.running ? 'Pause' : 'Resume') : st.pos + 1 >= st.lineup.length ? 'Final scores' : 'Next challenge'}
                </button>
              </div>
            )}
          </section>

          {st.contestants.length > 0 && (
            <aside className="teams" aria-label="Scoreboard">
              <h3>Scoreboard</h3>
              <ol className="mc-board">
                {board.map((c) => <li key={c.id}><b>{c.name}</b><output>{c.total}</output></li>)}
              </ol>
            </aside>
          )}
        </div>
      )}
      </div>
    </HostShell>
  );
}
