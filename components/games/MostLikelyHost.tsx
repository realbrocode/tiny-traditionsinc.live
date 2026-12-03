'use client';
import { useCallback, useEffect, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Countdown } from '../ui/Countdown';
import { Podium } from '../ui/Podium';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { MOST_LIKELY_TO } from '@/lib/content';
import { pollReducer, initPoll, mltPrompt, tally, leaders, mltAwards, NAME_PREFIX, type PollState, type PollAction, type PPlayer } from '@/lib/games/poll';
import { studioFor } from '@/lib/studio';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { drumroll, fanfare, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';

const game = GAME_BY_SLUG['most-likely-to'];
const reducer = withHydrate(pollReducer);
const NAME_AVS: SvgName[] = ['elf', 'santa', 'snowman', 'penguin', 'gingerbread', 'reindeer', 'star', 'cookie'];

export interface MLTView {
  game: 'most-likely-to'; phase: PollState['phase']; step: PollState['step']; roundId: number;
  prompt: string; players: PPlayer[]; voted: string[]; tally: Record<string, number> | null; leaders: string[];
}

export function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export default function MostLikelyHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('most-likely-to', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<PollState, PollAction>('tt:game:most-likely-to', reducer,
    (seed, mounted) => initPoll({ kind: 'mlt', count: MOST_LIKELY_TO.length, seed, demoLimit: serverUnlocked ? null : game.demo.limit, ...(mounted ? studioFor('most-likely-to') : {}) }), { version: 2 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [counting, setCounting] = useState(false);
  const [winnerShown, setWinnerShown] = useState(st.step === 'reveal');
  const prompt = mltPrompt(st);
  const t = tally(st);
  const top = st.step === 'reveal' ? leaders(t) : [];
  const solo = st.players.length === 0;

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const room = useHostRoom({
    game: 'most-likely-to',
    view: {
      game: 'most-likely-to', phase: st.phase, step: st.step, roundId: st.roundId, prompt, players: st.players,
      voted: Object.keys(st.votes), tally: st.step === 'reveal' && winnerShown ? t : null, leaders: winnerShown ? top : [],
    } satisfies MLTView,
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (voter, action) => { if (action.type === 'vote') dispatch({ type: 'vote', voter, choice: String(action.choice) }); },
  });

  const nVoted = Object.keys(st.votes).length;
  const online = room.roster.filter((p) => p.online).length;
  useEffect(() => { if (nVoted) pop(); }, [nVoted]);
  useEffect(() => {
    if (st.step !== 'vote' || solo || nVoted < Math.max(2, online)) return;
    const tm = setTimeout(() => dispatch({ type: 'reveal' }), 900);
    return () => clearTimeout(tm);
  }, [nVoted, online, st.step, solo, dispatch]);

  useEffect(() => { if (st.step === 'vote' && st.roundId) { setWinnerShown(false); say(`Who’s most likely to ${prompt}?`, { interrupt: true }); } }, [st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bars race first, then the big winner card.
  useEffect(() => {
    if (st.step !== 'reveal' || winnerShown) return;
    if (solo) { setWinnerShown(true); return; }
    drumroll(1.6);
    const tm = setTimeout(() => {
      setWinnerShown(true);
      const names = top.map((id) => st.players.find((p) => p.id === id)?.name).filter(Boolean) as string[];
      if (names.length) { fanfare(); confetti(120); say(`${joinNames(names)} ${names.length > 1 ? 'are' : 'is'} most likely to ${prompt}!`, { force: true, interrupt: true }); }
    }, 1900);
    return () => clearTimeout(tm);
  }, [st.step, st.roundId]); // eslint-disable-line react-hooks/exhaustive-deps

  const main = useCallback(() => {
    primeAudio();
    if (st.phase !== 'play' || counting) return;
    if (st.step === 'vote') { if (solo) setCounting(true); else dispatch({ type: 'reveal' }); }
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

  // Phone players, or family names picked in solo play.
  const who = (id: string): PPlayer | undefined => {
    if (!id.startsWith(NAME_PREFIX)) return st.players.find((p) => p.id === id);
    const name = id.slice(NAME_PREFIX.length);
    const i = st.names.indexOf(name);
    return i < 0 ? undefined : { id, name, avatar: NAME_AVS[i % NAME_AVS.length] };
  };
  const awards = mltAwards(st).flatMap((a) => { const p = who(a.id); return p ? [{ ...p, score: a.wins }] : []; });
  const picked = solo && st.step === 'reveal' ? top.map(who).filter(Boolean) as PPlayer[] : [];
  const left = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.shown) : null;
  const winners = top.map((id) => st.players.find((p) => p.id === id)).filter(Boolean) as PPlayer[];
  const maxVotes = Math.max(1, ...Object.values(t));
  const bars = st.players.map((p) => ({ ...p, n: t[p.id] ?? 0 })).filter((b) => b.n > 0).sort((a, b) => b.n - a.n);

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => { setCounting(false); dispatch({ type: 'restart', seed: freshSeed(), ...studioFor('most-likely-to') }); }}
      lede="Nutmeg reads the prompt, everyone points at the guilty party. With phones, votes are secret and the TV reveals the verdict."
      nav={<nav className="seg" aria-label="Game"><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      demoNote={left !== null ? `Demo · ${left} prompts left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Vote in secret on your phone. You can vote for yourself!" />}
      phonesOpen={phonesOpen} players={st.players.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'The verdict is in', title: <>Most likely<br />to party!</>,
        lede: awards[0] ? `${awards[0].name} was voted “most likely” the most times. Merry Christmas, you lovable troublemakers!` : 'Thanks for playing! No hard feelings, okay? Merry Christmas from the Tiny Village.',
        winners: awards.map((a) => a.name),
        extra: <Podium entries={awards} unit={awards[0]?.score === 1 ? 'win' : 'wins'} />,
        cast: ['gingerbread', 'reindeer', 'santa', 'penguin', 'cookie'],
      }}
    >
      {!solo && <PlayerStrip players={st.players} activeId={null} />}
      <div className="mlt-stage">
        <div className={`tt-card peek mlt-card ${st.step === 'vote' ? 'pop' : ''} ${st.step === 'reveal' ? 'compact' : ''}`} key={st.roundId}>
          <div className="peeker"><Character name="gingerbread" mood={st.step === 'reveal' ? 'gasp' : 'hop'} moodKey={`${st.roundId}-${st.step}`} /></div>
          <span className="tag">Prompt {st.shown} · Nutmeg asks</span>
          <h2><small>Who’s most likely to…</small>{prompt}?</h2>
        </div>

        {st.step === 'vote' && !solo && (
          <div className="voters" aria-label={`${nVoted} of ${st.players.length} voted`}>
            {st.players.map((p) => (
              <span key={p.id} className={`voter ${st.votes[p.id] ? 'done' : ''}`}>
                <span className="av"><Character name={p.avatar as SvgName} mood="still" /></span>
                {st.votes[p.id] && <span className="tick" aria-hidden="true">✓</span>}
              </span>
            ))}
            <span className="hint">{nVoted}/{st.players.length} voted</span>
          </div>
        )}

        {st.step === 'vote' && solo && !counting && (
          <p className="hint">Think about it… then on the count of three, everyone points!</p>
        )}
        {counting && <Countdown word="POINT!" onDone={() => { setCounting(false); dispatch({ type: 'reveal' }); }} />}

        {st.step === 'reveal' && <div className="reveal-row">
        {!solo && (
          <div className="bar-race" aria-label="Votes">
            {bars.length === 0 && <p className="hint">No votes this time!</p>}
            {bars.map((b, i) => (
              <div key={b.id} className={`bar ${top.includes(b.id) && winnerShown ? 'win' : ''}`} style={{ ['--w' as string]: `${(b.n / maxVotes) * 100}%`, ['--d' as string]: `${i * 120}ms` }}>
                <span className="av"><Character name={b.avatar as SvgName} mood={top.includes(b.id) && winnerShown ? 'cheer' : 'still'} /></span>
                <b>{b.name}</b>
                <span className="fill"><span>{b.n}</span></span>
              </div>
            ))}
          </div>
        )}

        {winnerShown && (solo ? (picked.length ? (
          <div className="tt-card butter verdict pop" key={picked[0].id}>
            <span className="tag">The verdict</span>
            <h3>{picked[0].name} is <em>most</em> likely to… {prompt}!</h3>
            <p>Explain yourself! <button className="linkish" onClick={() => dispatch({ type: 'pick', name: picked[0].name })}>Wrong person?</button></p>
          </div>
        ) : (
          <div className="tt-card butter verdict pop">
            <h3>Who got the most fingers?</h3>
            {st.names.length ? (
              <div className="name-picks" role="group" aria-label="Pick who got the most fingers">
                {st.names.map((n, i) => (
                  <button key={n} className="name-pick" onClick={() => { fanfare(); confetti(90); dispatch({ type: 'pick', name: n }); say(`${n} is most likely to ${prompt}!`, { interrupt: true }); }}>
                    <span className="av"><Character name={NAME_AVS[i % NAME_AVS.length]} mood="still" /></span>{n}
                  </button>
                ))}
              </div>
            ) : <p>They have to explain themselves. No excuses accepted!</p>}
          </div>
        )) : winners.length > 0 && (
          <div className="tt-card butter verdict pop">
            <span className="tag">The verdict</span>
            <h3>{joinNames(winners.map((w) => w.name))} {winners.length > 1 ? 'are' : 'is'} <em>most</em> likely to… {prompt}!</h3>
            <p>{winners.length > 1 ? 'A tie! You both have some explaining to do.' : 'Explain yourself!'}</p>
          </div>
        ))}
        </div>}

        {st.step === 'demo' ? (
          <div className="bg-upsell">
            <p><b>That’s the {st.demoLimit}-prompt demo!</b> Unlock every prompt with the code in your Most Likely To PDF.</p>
            <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
          </div>
        ) : !counting && (
          <button className="big-btn" onClick={main} disabled={st.step === 'reveal' && !winnerShown}>
            {st.step === 'vote' ? (solo ? '3-2-1 point!' : 'Reveal votes') : 'Next prompt'}
          </button>
        )}
      </div>
    </HostShell>
  );
}

