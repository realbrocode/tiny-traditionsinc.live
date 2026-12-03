'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { RingTimer } from '../ui/RingTimer';
import { Podium } from '../ui/Podium';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { TRIVIA } from '@/lib/content';
import { triviaReducer, initTrivia, choicesFor, leaderboard, roundOf, LETTERS, ROUND_SIZE, type TriviaState, type TriviaAction } from '@/lib/games/trivia';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, tick, ding, boop, fanfare, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';

const game = GAME_BY_SLUG.trivia;
const reducer = withHydrate(triviaReducer);

export interface TriviaView {
  game: 'trivia'; phase: TriviaState['phase']; step: TriviaState['step']; askId: number;
  qNo: number; round: number; question: string; choices: string[]; correct: number | null;
  answered: string[]; points: Record<string, number>; scores: Record<string, number>; rank: string[];
}

export default function TriviaHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('trivia', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<TriviaState, TriviaAction>('tt:game:trivia', reducer, (seed) => initTrivia({ seed, demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const q = TRIVIA[st.q];
  const { choices, correct } = useMemo(() => choicesFor(st.seed, st.q), [st.seed, st.q]);
  const revealed = st.step === 'reveal' || st.step === 'break' || st.step === 'demo';
  const board = leaderboard(st);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const room = useHostRoom({
    game: 'trivia',
    view: {
      game: 'trivia', phase: st.phase, step: st.step, askId: st.askId, qNo: (st.q % ROUND_SIZE) + 1, round: roundOf(st.q),
      question: q.q, choices, correct: revealed ? correct : null, answered: Object.keys(st.answers),
      points: revealed ? st.lastPoints : {}, scores: st.scores, rank: board.map((p) => p.id),
    } satisfies TriviaView,
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (playerId, action) => { if (action.type === 'answer') dispatch({ type: 'answer', playerId, choice: Number(action.choice), at: Date.now() }); },
  });

  // Clock for the ring timer.
  const timing = st.phase === 'play' && st.step === 'ask' && st.timerSec > 0;
  useEffect(() => {
    if (!timing) return;
    const i = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(i);
  }, [timing]);
  const left = timing ? Math.max(0, st.timerSec - (now - st.askedAt) / 1000) : st.timerSec;
  const whole = Math.ceil(left);
  useEffect(() => {
    if (!timing) return;
    if (whole === 0) { bell(CHIME.timeUp); dispatch({ type: 'reveal' }); }
    else if (whole <= 5) tick(whole <= 3);
  }, [whole, timing, dispatch]);

  // Everyone on a phone answered: reveal a beat later.
  const nAnswered = Object.keys(st.answers).length;
  const online = room.roster.filter((p) => p.online).length;
  useEffect(() => {
    if (st.step !== 'ask' || !st.players.length || nAnswered < Math.max(1, online)) return;
    const t = setTimeout(() => dispatch({ type: 'reveal' }), 900);
    return () => clearTimeout(t);
  }, [nAnswered, online, st.step, st.players.length, dispatch]);
  useEffect(() => { if (nAnswered) pop(); }, [nAnswered]);

  // Read the question out loud; celebrate the reveal.
  useEffect(() => { if (st.step === 'ask' && st.askId) say(q.q, { interrupt: true }); }, [st.askId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (st.step !== 'reveal') return;
    ding();
    say(`The answer is: ${q.a}!`, { interrupt: true });
    if (Object.values(st.lastPoints).some((p) => p > 0)) confetti(60);
  }, [st.step, st.askId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end') { fanfare(); confetti(240); } }, [st.phase]);

  const main = useCallback(() => {
    primeAudio();
    if (st.phase !== 'play') return;
    if (st.step === 'ask') dispatch({ type: 'reveal' });
    else dispatch({ type: 'next', at: Date.now() });
  }, [st.phase, st.step, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.key === 'ArrowRight') { e.preventDefault(); main(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, main]);

  const solo = st.players.length === 0;
  const counts = [0, 1, 2, 3].map((c) => Object.values(st.answers).filter((a) => a.choice === c).length);
  const left5 = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.asked) : null;
  const teamsSorted = [...st.teams].sort((a, b) => b.score - a.score);

  const nav = (
    <nav className="seg" aria-label="Rounds">
      {[0, 1].map((r) => (
        <button key={r} className={`pill-btn ${roundOf(st.q) === r ? 'on' : ''}`} aria-current={roundOf(st.q) === r ? 'step' : undefined}
          onClick={() => dispatch({ type: 'round', round: r as 0 | 1, at: Date.now() })}>Round {r + 1}</button>
      ))}
      <button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button>
    </nav>
  );

  const settings = (
    <>
      <div className="toggle-row">
        <label>Answer timer<small>Phones score more for fast answers</small></label>
        <span className="seg light">
          {[0, 10, 20, 30].map((s) => <button key={s} className={`pill-btn ${st.timerSec === s ? 'on' : ''}`} onClick={() => dispatch({ type: 'timerSec', sec: s })}>{s ? `${s}s` : 'Off'}</button>)}
        </span>
      </div>
      <div className="toggle-row">
        <label>Teams (no phones)<small>Keep score with +1 and −1</small></label>
        <span className="stepper">
          <button aria-label="Fewer teams" onClick={() => dispatch({ type: 'teams', count: st.teams.length - 1 })}>−</button>
          <output>{st.teams.length}</output>
          <button aria-label="More teams" onClick={() => dispatch({ type: 'teams', count: st.teams.length + 1 })}>+</button>
        </span>
      </div>
    </>
  );

  const endEntries = solo
    ? teamsSorted.map((t, i) => ({ id: String(i), name: t.name, avatar: (['star', 'gingerbread', 'elf', 'snowman'] as SvgName[])[st.teams.indexOf(t)] ?? 'star', score: t.score }))
    : board.map((p) => ({ ...p, score: p.score }));

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start', at: Date.now() })}
      onRestart={() => dispatch({ type: 'restart', seed: freshSeed() })}
      lede="Nutmeg hosts a game show in your living room. Play in teams on one screen, or add phones and race to answer A, B, C or D."
      nav={nav} settings={settings}
      demoNote={left5 !== null ? `Demo · ${left5} questions left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Answer on your phone. Fast and right scores the most!" />}
      phonesOpen={phonesOpen} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Final scores', title: <>And the winner<br />is…</>,
        lede: endEntries[0] ? `${endEntries[0].name}! Crumbtastic. Merry Christmas from Nutmeg and the Tiny Village.` : 'Thanks for playing! Merry Christmas from the Tiny Village.',
        extra: <Podium entries={endEntries} unit={solo ? 'pts' : ''} />,
        cast: ['gingerbread', 'star', 'santa', 'penguin', 'elf'],
      }}
    >
      {!solo && <PlayerStrip players={st.players} scores={st.scores} activeId={null} />}
      <div className={`tv-grid ${solo ? 'with-side' : ''}`}>
        <section className="tv-main" aria-live="polite">
          <div className={`tt-card peek tv-q ${st.step === 'ask' ? 'pop' : ''}`} key={st.askId}>
            <div className="peeker"><Character name="gingerbread" mood={revealed ? 'cheer' : 'hop'} moodKey={`${st.askId}-${revealed}`} /></div>
            <div className="tv-q-head">
              <span className="tag">Round {roundOf(st.q) + 1} · Question {(st.q % ROUND_SIZE) + 1} of {ROUND_SIZE}</span>
              {st.step === 'ask' && st.timerSec > 0 && <RingTimer left={left} total={st.timerSec} />}
            </div>
            <h2>{q.q}</h2>
          </div>

          <ol className={`tv-answers ${revealed ? 'revealed' : ''}`}>
            {choices.map((c, i) => (
              <li key={i} className={`ans a${i} ${revealed && i === correct ? 'ok' : ''} ${revealed && i !== correct ? 'dim' : ''}`}>
                <span className="letter">{LETTERS[i]}</span>
                <span className="txt">{c}</span>
                {!solo && revealed && <span className="cnt" aria-label={`${counts[i]} picked this`}>{counts[i]}</span>}
              </li>
            ))}
          </ol>

          {st.step === 'demo' ? (
            <div className="bg-upsell">
              <p><b>That’s the {st.demoLimit}-question demo!</b> Unlock all 40 questions with the code in your Trivia PDF.</p>
              <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
            </div>
          ) : (
            <div className="tv-controls">
              {!solo && st.step === 'ask' && <span className="hint">{nAnswered}/{st.players.length} answered</span>}
              <button className="big-btn" onClick={main}>{st.step === 'ask' ? 'Show answer' : st.q === TRIVIA.length - 1 ? 'Final scores' : 'Next question'}</button>
            </div>
          )}
        </section>

        {solo && (
          <aside className="teams" aria-label="Team scores">
            <h3>Scoreboard</h3>
            {st.teams.map((t, i) => (
              <div className="team" key={i}>
                <input aria-label={`Team ${i + 1} name`} value={t.name} onChange={(e) => dispatch({ type: 'teamName', team: i, name: e.target.value })} />
                <div className="team-score">
                  <button aria-label={`${t.name} minus one`} onClick={() => { boop(); dispatch({ type: 'teamScore', team: i, delta: -1 }); }}>−1</button>
                  <output>{t.score}</output>
                  <button aria-label={`${t.name} plus one`} onClick={() => { bell(CHIME.small); dispatch({ type: 'teamScore', team: i, delta: 1 }); }}>+1</button>
                </div>
              </div>
            ))}
          </aside>
        )}
      </div>

      {st.step === 'break' && st.phase === 'play' && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="half-title">
          <span className="sticker">Half time!</span>
          <h1 id="half-title">Round 1<br />done!</h1>
          <p className="lede">{endEntries[0] ? `${endEntries[0].name} is in the lead. Twenty more questions to go!` : 'Twenty more questions to go!'}</p>
          <Podium entries={endEntries} unit={solo ? 'pts' : ''} />
          <button className="big-btn" autoFocus onClick={() => { primeAudio(); bell(CHIME.start); dispatch({ type: 'next', at: Date.now() }); }}>Start Round 2</button>
        </div>
      )}
    </HostShell>
  );
}
