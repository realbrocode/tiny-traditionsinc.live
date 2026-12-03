'use client';
import { useCallback, useEffect } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Icon } from '../ui/Icon';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { TREASURE_HUNT } from '@/lib/content';
import { huntReducer, initHunt, playable, setupList, type HuntState, type HuntAction } from '@/lib/games/treasureHunt';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, fanfare, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';

const game = GAME_BY_SLUG['treasure-hunt'];
const reducer = withHydrate(huntReducer);

export default function TreasureHuntHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('treasure-hunt', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<HuntState, HuntAction>('tt:game:treasure-hunt', reducer, () => initHunt({ demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const n = playable(st);
  const list = setupList(n);
  const done = st.hidden.slice(0, n).filter(Boolean).length;
  const clue = TREASURE_HUNT[st.clue];

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);
  useEffect(() => { if (st.mode === 'hunt' && st.phase === 'play') say(`Clue ${st.clue + 1}. ${clue.clue}`, { interrupt: true }); }, [st.clue, st.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.foundId && st.phase === 'play') { bell(CHIME.big); confetti(60); } }, [st.foundId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end' && st.found >= n) { fanfare(); confetti(320); say('You found it! The treasure is yours!', { force: true }); } }, [st.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useCallback(() => { primeAudio(); dispatch({ type: 'found' }); }, [dispatch]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || st.mode !== 'hunt' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); found(); }
      else if (e.key === 'ArrowLeft') dispatch({ type: 'back' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.mode, found, dispatch]);

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart' })}
      lede="Juniper helps grown-ups hide the clues, then reads each one out for the kids. Find them all to win the treasure!"
      nav={st.phase === 'play' ? (
        <nav className="seg" aria-label="Mode">
          <button className={`pill-btn ${st.mode === 'setup' ? 'on' : ''}`} onClick={() => dispatch({ type: 'setup' })}>Grown-up setup</button>
          <button className={`pill-btn ${st.mode === 'hunt' ? 'on' : ''}`} onClick={() => dispatch({ type: 'hunt' })}>The hunt</button>
        </nav>
      ) : null}
      demoNote={st.demoLimit !== null ? `Demo · ${st.demoLimit} clues` : null}
      end={{
        sticker: 'Treasure found!', title: <>You found<br />it!</>,
        lede: 'Brilliant detective work, treasure hunters! Merry Christmas from Juniper and the Tiny Village.',
        cast: ['elf', 'stocking', 'star', 'gift', 'santa'],
      }}
    >
      {st.mode === 'setup' ? (
        <div className="th-setup">
          <div className="tt-card th-check">
            <span className="tag">Grown-ups only · {done} of {n} done</span>
            <h2>Hide the clues</h2>
            <p>Print the clue cards from your PDF. Kids start with clue 1, and each clue leads to the next.</p>
            <ol>
              <li className="th-item given"><span className="box"><Icon name="gift" size={18} /></span><span>Keep <b>clue 1</b> to hand to the kids</span></li>
              {list.map((l, i) => (
                <li key={i}>
                  <label className={`th-item ${st.hidden[i] ? 'on' : ''}`}>
                    <input type="checkbox" className="sr-only" checked={st.hidden[i]} onChange={(e) => { pop(); dispatch({ type: 'hide', clue: i, on: e.target.checked }); }} />
                    <span className="box" aria-hidden="true">{st.hidden[i] && <Icon name="check" size={20} />}</span>
                    <span>{l.text} <b>{l.spot}</b></span>
                  </label>
                </li>
              ))}
            </ol>
            <div className="th-foot">
              <span className="toggle-row th-count">
                <label>Clues in this hunt</label>
                <span className="stepper">
                  <button aria-label="Fewer clues" onClick={() => dispatch({ type: 'count', count: st.count - 1 })}>−</button>
                  <output>{n}</output>
                  <button aria-label="More clues" onClick={() => dispatch({ type: 'count', count: st.count + 1 })} disabled={st.demoLimit !== null}>+</button>
                </span>
              </span>
              <button className="big-btn" onClick={() => { primeAudio(); bell(CHIME.start); dispatch({ type: 'hunt' }); }}>{done >= n ? 'Start the hunt!' : 'Start anyway'}</button>
            </div>
            {st.demoLimit !== null && <p className="fine">The free demo uses {st.demoLimit} clues. <a href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get all {TREASURE_HUNT.length}</a> with the code in your PDF.</p>}
          </div>
        </div>
      ) : (
        <div className="th-hunt">
          <ol className="th-trail" aria-label={`${st.found} of ${n} clues found`}>
            {Array.from({ length: n }, (_, i) => (
              <li key={i} className={i < st.found ? 'found' : i === st.clue ? 'now' : ''}><Character name="star" mood={i === st.clue ? 'bounce' : 'still'} /></li>
            ))}
            <li className="chest"><Character name="gift" mood="still" /></li>
          </ol>
          <div className="tt-card peek th-clue pop" key={st.clue}>
            <div className="peeker"><Character name="elf" mood="hop" moodKey={st.clue} /></div>
            <span className="tag">Clue {st.clue + 1} of {n}</span>
            <h2>{clue.clue}</h2>
          </div>
          <div className="tv-controls">
            {st.clue > 0 && <button className="tool-btn" aria-label="Previous clue" onClick={() => dispatch({ type: 'back' })}><Icon name="back" /></button>}
            <button className="pill-btn" onClick={() => say(clue.clue, { force: true, interrupt: true })}>Read it again</button>
            <button className="big-btn pine" onClick={found}>{st.clue + 1 >= n ? 'We found the treasure!' : 'We found the next clue!'}</button>
          </div>
        </div>
      )}
    </HostShell>
  );
}
