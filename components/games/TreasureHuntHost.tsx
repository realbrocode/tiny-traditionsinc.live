'use client';
import { useCallback, useEffect, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Icon } from '../ui/Icon';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import {
  huntReducer, initHunt, playable, setupList, cluesFor, clueText, answerFor, hintText, LEVELS, type HuntState, type HuntAction,
} from '@/lib/games/treasureHunt';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, fanfare, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { fmtClock } from '@/lib/useClock';
import '@/app/hunt-minute.css';

const game = GAME_BY_SLUG['treasure-hunt'];
const reducer = withHydrate(huntReducer);

function useElapsed(from: number | null, to: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (from === null || to !== null) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [from, to]);
  return from === null ? 0 : Math.max(0, Math.floor(((to ?? now) - from) / 1000));
}

export default function TreasureHuntHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('treasure-hunt', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<HuntState, HuntAction>('tt:game:treasure-hunt', reducer, () => initHunt({ demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 2 });
  const clues = cluesFor(st.level);
  const total = clues.length;
  const n = playable(st);
  const list = setupList(st);
  const hiddenCount = list.filter((_, i) => st.hidden[i]).length;
  const text = clueText(st, st.clue);
  const elapsed = useElapsed(st.startedAt, st.endedAt);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);
  useEffect(() => { if (st.mode === 'hunt' && st.phase === 'play') say(`Clue ${st.clue + 1}. ${text}`, { interrupt: true }); }, [st.clue, st.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.foundId && st.phase === 'play') { bell(CHIME.big); confetti(60); } }, [st.foundId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end' && st.endedAt) { fanfare(); confetti(360); setTimeout(() => confetti(200), 700); say('You found the treasure!', { force: true }); } }, [st.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useCallback(() => { primeAudio(); dispatch({ type: 'found', now: Date.now() }); }, [dispatch]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || st.mode !== 'hunt' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); found(); }
      else if (e.key === 'ArrowLeft') dispatch({ type: 'back' });
      else if (e.key === 'h' || e.key === 'H') dispatch({ type: 'hint' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.mode, found, dispatch]);

  const levelName = LEVELS.find((l) => l.id === st.level)!.title;
  const time = fmtClock(elapsed);

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart' })}
      lede="Juniper drew a map of the North Pole. Pick Kids or Teens, hide the cards, then follow the clues. Stuck? Ask for a hint!"
      nav={st.phase === 'play' && st.mode !== 'level' ? (
        <nav className="seg" aria-label="Mode">
          <button className="pill-btn" onClick={() => dispatch({ type: 'pickLevel' })}>{levelName}</button>
          <button className={`pill-btn ${st.mode === 'setup' ? 'on' : ''}`} onClick={() => dispatch({ type: 'setup' })}>Grown-up setup</button>
          <button className={`pill-btn ${st.mode === 'hunt' || st.mode === 'demo' ? 'on' : ''}`} onClick={() => { if (st.mode !== 'hunt' && st.mode !== 'demo') dispatch({ type: 'hunt', now: Date.now() }); }}>The hunt</button>
        </nav>
      ) : null}
      demoNote={st.demoLimit !== null ? `Demo · ${st.demoLimit} clues` : null}
      end={{
        sticker: 'Treasure found!', title: <>You found<br />the treasure!</>,
        lede: st.endedAt ? `All ${total} clues in ${time}${st.hints ? ` with ${st.hints} hint${st.hints === 1 ? '' : 's'}` : ', no hints'}. Brilliant detective work! Merry Christmas from Juniper and the Tiny Village.` : 'Brilliant detective work, treasure hunters! Merry Christmas from Juniper and the Tiny Village.',
        cast: ['elf', 'stocking', 'star', 'gift', 'santa'],
      }}
    >
      <div className="th-map">
        {st.mode === 'level' && (
          <div className="th-levels">
            <h2>Who’s hunting today?</h2>
            <div className="th-level-row">
              {LEVELS.map((l) => (
                <button key={l.id} className={`th-level ${l.id}`} onClick={() => { primeAudio(); pop(); dispatch({ type: 'level', level: l.id }); }}>
                  <span className="av"><Character name={l.id === 'kids' ? 'elf' : 'reindeer'} mood="hop" /></span>
                  <b>{l.title}</b>
                  <small>{l.blurb}</small>
                  <em>“{cluesFor(l.id)[0].clue.slice(0, 64)}…”</em>
                </button>
              ))}
            </div>
          </div>
        )}

        {st.mode === 'setup' && (
          <div className="th-parchment th-check">
            <span className="th-tag">Grown-ups only · {levelName} · {hiddenCount} of {total} done</span>
            <h2>Hide the cards</h2>
            <p>Print the {levelName.toLowerCase()} cards from your PDF. Each card hides at the answer of the card before it.</p>
            <ol>
              <li className="th-item given"><span className="box"><Icon name="gift" size={18} /></span><span>Keep <b>card 1</b> to hand to the hunters (or read it on screen)</span></li>
              {list.map((l, i) => (
                <li key={i}>
                  <label className={`th-item ${st.hidden[i] ? 'on' : ''}`}>
                    <input type="checkbox" className="sr-only" checked={Boolean(st.hidden[i])} onChange={(e) => { pop(); dispatch({ type: 'hide', item: i, on: e.target.checked }); }} />
                    <span className="box" aria-hidden="true">{st.hidden[i] && <Icon name="check" size={20} />}</span>
                    <span>{l.text} <b>{l.spot}</b></span>
                  </label>
                </li>
              ))}
            </ol>
            <div className="field th-prize">
              <label htmlFor="th-prize">Where is the gift hidden? <small>(fills the blank on the last card)</small></label>
              <input id="th-prize" value={st.prizeSpot} maxLength={60} placeholder="e.g. the laundry basket" onChange={(e) => dispatch({ type: 'prize', spot: e.target.value })} />
            </div>
            <div className="th-foot">
              <button className="big-btn" onClick={() => { primeAudio(); bell(CHIME.start); dispatch({ type: 'hunt', now: Date.now() }); }}>{hiddenCount >= total ? 'Start the hunt!' : 'Start anyway'}</button>
            </div>
            {st.demoLimit !== null && <p className="fine">The free demo plays {st.demoLimit} clues. <a href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get all {total}</a> with the code in your PDF.</p>}
          </div>
        )}

        {(st.mode === 'hunt' || st.mode === 'demo') && (
          <div className="th-hunt">
            <div className="th-top">
              <ol className="th-trail" aria-label={`${st.clue} of ${total} clues found`}>
                {clues.map((_, i) => (
                  <li key={i} className={i < st.clue || st.mode === 'demo' && i <= st.clue ? 'found' : i === st.clue ? 'now' : i >= n ? 'locked' : ''}>
                    <span>{i + 1}</span>
                  </li>
                ))}
                <li className="chest" aria-label="Treasure"><Character name="gift" mood={st.clue === total - 1 ? 'bounce' : 'still'} /></li>
              </ol>
              <div className="th-timer" role="timer" aria-label={`Time ${time}`}><Icon name="play" size={16} /> {time}</div>
            </div>

            {st.mode === 'demo' ? (
              <div className="bg-upsell">
                <p><b>That’s the {st.demoLimit}-clue demo!</b> Unlock all {total} {levelName.toLowerCase()} clues with the code in your Treasure Hunt PDF.</p>
                <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
              </div>
            ) : (
              <>
                <div className="th-parchment th-clue pop" key={st.clue}>
                  <div className="th-peeker"><Character name="elf" mood="hop" moodKey={st.clue} /></div>
                  <span className="th-tag">Clue {st.clue + 1} of {total}</span>
                  <h2>{text}</h2>
                  {st.hint > 0 && <p className="th-hint" role="status">{hintText(answerFor(st, st.clue), st.hint as 1 | 2)}</p>}
                </div>
                <div className="tv-controls">
                  {st.clue > 0 && <button className="tool-btn" aria-label="Previous clue" onClick={() => dispatch({ type: 'back' })}><Icon name="back" /></button>}
                  <button className="pill-btn" onClick={() => say(text, { force: true, interrupt: true })}>Read it again</button>
                  <button className="pill-btn butter" onClick={() => { pop(); dispatch({ type: 'hint' }); }} disabled={st.hint >= 2}>
                    {st.hint === 0 ? 'Hint' : st.hint === 1 ? 'Bigger hint' : 'No more hints'}
                  </button>
                  <button className="big-btn" onClick={found}>{st.clue + 1 >= total ? 'We found the treasure!' : 'Found it!'}</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </HostShell>
  );
}
