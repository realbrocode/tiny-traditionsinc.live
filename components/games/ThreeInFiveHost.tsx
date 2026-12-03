'use client';
import { useCallback, useEffect, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Podium } from '../ui/Podium';
import { Thumb } from '../ui/Thumb';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { fiveReducer, initFive, prompt, onSpot, judgesOf, judgeResult, type FiveState, type FiveAction } from '@/lib/games/threeInFive';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, tick, buzz, ding, boop, fanfare, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { freshSeed } from '@/lib/rng';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';

const game = GAME_BY_SLUG['three-in-five'];
const reducer = withHydrate(fiveReducer);
const WORDS = { 3: 'three', 4: 'four' } as const;

export interface FiveView {
  game: 'three-in-five'; phase: FiveState['phase']; step: FiveState['step']; roundId: number;
  prompt: string; need: 3 | 4; spotId: string | null; spotName: string | null; judged: string[]; lastOk: boolean | null; scores: Record<string, number>;
}

export default function ThreeInFiveHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('three-in-five', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<FiveState, FiveAction>('tt:game:three-in-five', reducer, (seed) => initFive({ seed, demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [count, setCount] = useState(5);
  const solo = st.players.length === 0;
  const spot = onSpot(st);
  const judges = judgesOf(st);
  const text = prompt(st);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const room = useHostRoom({
    game: 'three-in-five',
    view: {
      game: 'three-in-five', phase: st.phase, step: st.step, roundId: st.roundId, prompt: text, need: st.need,
      spotId: spot?.id ?? null, spotName: spot?.name ?? null, judged: Object.keys(st.judges), lastOk: st.lastOk, scores: st.scores,
    } satisfies FiveView,
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (judge, action) => { if (action.type === 'judge') dispatch({ type: 'judge', judge, ok: Boolean(action.ok) }); },
  });

  // Five-second countdown while Comet runs across.
  useEffect(() => {
    if (st.step !== 'go') return;
    setCount(5);
    say(`Name ${WORDS[st.need]} ${text}. Go!`, { interrupt: true });
    let n = 5;
    const i = setInterval(() => {
      n -= 1; setCount(n);
      if (n > 0) tick(n <= 2);
      else { clearInterval(i); buzz(); dispatch({ type: 'stop' }); }
    }, 1000);
    return () => clearInterval(i);
  }, [st.step, st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every judge has voted: settle it.
  const nJudged = Object.keys(st.judges).length;
  useEffect(() => { if (nJudged) pop(); }, [nJudged]);
  useEffect(() => {
    if (st.step !== 'judge' || solo || !judges.length || nJudged < judges.length) return;
    const t = setTimeout(() => dispatch({ type: 'verdict', ok: judgeResult(st) ?? false }), 700);
    return () => clearTimeout(t);
  }, [nJudged, st.step, solo, judges.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (st.step !== 'result' || st.lastOk === null) return;
    if (st.lastOk) { ding(); confetti(70); say('Nailed it!', { interrupt: true }); } else { boop(); say('So close!', { interrupt: true }); }
  }, [st.step, st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.step === 'ready' && st.need === 4) bell(CHIME.wild); }, [st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end') { fanfare(); confetti(200); } }, [st.phase]);

  const main = useCallback(() => {
    primeAudio();
    if (st.phase !== 'play') return;
    if (st.step === 'ready') { bell(CHIME.start); dispatch({ type: 'go' }); }
    else if (st.step === 'result') dispatch({ type: 'next' });
  }, [st.phase, st.step, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.key === 'ArrowRight') { e.preventDefault(); main(); }
      else if (st.step === 'judge' && (e.key === 'y' || e.key === 'n')) dispatch({ type: 'verdict', ok: e.key === 'y' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.step, main, dispatch]);

  const demoLeft = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.shown) : null;
  const ranked = st.players.map((p) => ({ ...p, score: st.scores[p.id] ?? 0 })).sort((a, b) => b.score - a.score);
  const ups = Object.values(st.judges).filter(Boolean).length;

  const settings = (
    <div className="toggle-row">
      <label htmlFor="five-harder">Harder mode<small>Three right in a row? Next one asks for four.</small></label>
      <input id="five-harder" type="checkbox" className="switch" checked={st.harder} onChange={(e) => dispatch({ type: 'harder', on: e.target.checked })} />
    </div>
  );

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart', seed: freshSeed() })}
      lede="Comet the reindeer is the fastest in the village. Can you name three things before he crosses the screen?"
      nav={<nav className="seg" aria-label="Game"><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      settings={settings}
      demoNote={demoLeft !== null ? `Demo · ${demoLeft} prompts left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Players take turns on the spot. Everyone else judges on their phone." />}
      phonesOpen={phonesOpen} players={st.players.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Five seconds of fame', title: <>Speedy<br />work!</>,
        lede: ranked[0] ? `${ranked[0].name} named the most. Comet is impressed! Merry Christmas.` : `You nailed ${st.tally.ok} of ${st.tally.ok + st.tally.miss}. Comet is impressed! Merry Christmas.`,
        winners: ranked.filter((r) => r.score > 0).map((r) => r.name),
        extra: ranked.length ? <Podium entries={ranked} /> : undefined,
        cast: ['reindeer', 'star', 'santa', 'snowman', 'elf'],
      }}
    >
      {!solo && <PlayerStrip players={st.players} activeId={spot?.id ?? null} scores={st.scores} />}
      <div className={`five-stage ${st.step === 'go' || st.step === 'judge' || st.step === 'result' ? 'after' : ''}`}>
        {st.need === 4 && st.step !== 'demo' && <span className="sticker harder">Harder mode: name FOUR!</span>}
        <div className={`tt-card peek five-card ${st.step === 'ready' ? 'pop' : ''}`} key={st.roundId}>
          <div className="peeker"><Character name="reindeer" mood={st.step === 'result' ? (st.lastOk ? 'cheer' : 'gasp') : 'hop'} moodKey={`${st.roundId}-${st.step}`} /></div>
          <span className="tag">{spot ? `${spot.name}, you’re on the spot!` : `Prompt ${st.shown} · Comet asks`}</span>
          <h2><small>Name {WORDS[st.need]}…</small>{text}</h2>
        </div>

        {st.step === 'go' && (
          <div className="five-run" role="timer" aria-label={`${count} seconds`}>
            <div className="track"><span className="comet"><Character name="reindeer" mood="still" /></span></div>
            <b className="count" key={count}>{count || 'TIME!'}</b>
          </div>
        )}

        {st.step === 'judge' && (
          <div className="five-judge">
            <h3>Did {spot ? spot.name : 'they'} name {WORDS[st.need]}?</h3>
            {!solo && judges.length > 0 && <p className="hint">{nJudged}/{judges.length} judges · {ups} up, {nJudged - ups} down</p>}
            <div className="tv-controls">
              <button className="big-btn pine" onClick={() => dispatch({ type: 'verdict', ok: true })}><Thumb up /> Yes!</button>
              <button className="big-btn cream" onClick={() => dispatch({ type: 'verdict', ok: false })}><Thumb /> Nope</button>
            </div>
          </div>
        )}

        {st.step === 'result' && (
          <div className="tt-card butter verdict pop">
            <h3>{st.lastOk ? 'Nailed it!' : 'So close!'}</h3>
            <p>{st.lastOk ? (spot ? `+${st.need - 2} for ${spot.name}.` : `That’s ${st.tally.ok} so far.`) : 'Comet was just too fast this time.'}</p>
          </div>
        )}

        {st.step === 'demo' ? (
          <div className="bg-upsell">
            <p><b>That’s the {st.demoLimit}-prompt demo!</b> Unlock all 36 prompts with the code in your Three in Five PDF.</p>
            <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
          </div>
        ) : (st.step === 'ready' || st.step === 'result') && (
          <button className="big-btn" onClick={main}>{st.step === 'ready' ? 'GO!' : 'Next prompt'}</button>
        )}
        {solo && st.phase === 'play' && <p className="hint">Score: {st.tally.ok} nailed · {st.tally.miss} missed</p>}
      </div>
    </HostShell>
  );
}
