'use client';
import { useCallback, useEffect, useRef } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Icon } from '../ui/Icon';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { lrReducer, initLR, SENTENCES, wordDelay, demoOver, type LRState, type LRAction } from '@/lib/games/leftRight';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { useSettings } from '@/lib/settings';
import { whoosh, fanfare, primeAudio, bell, CHIME } from '@/lib/audio';
import { say, stopSpeaking } from '@/lib/speech';
import { confetti } from '@/lib/fx';

const game = GAME_BY_SLUG['left-right'];
const reducer = withHydrate(lrReducer);

export default function LeftRightHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('left-right', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<LRState, LRAction>('tt:game:left-right', reducer, () => ({ ...initLR({ demoLimit: serverUnlocked ? null : game.demo.limit }), playing: false }), { version: 1, hydrate: (s) => ({ ...s, playing: false }) });
  const { voice } = useSettings();
  const words = SENTENCES[st.sentence];
  const spokenFor = useRef(-1);

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  // Karaoke: reveal one word at a time at the chosen speed.
  useEffect(() => {
    if (!st.playing || st.phase !== 'play') return;
    const w = words[Math.max(0, st.word - 1)];
    const delay = st.word === 0 ? 700 : wordDelay(w, st.wpm);
    const t = setTimeout(() => dispatch({ type: 'step' }), delay);
    return () => clearTimeout(t);
  }, [st.playing, st.phase, st.sentence, st.word, st.wpm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read each sentence aloud as it starts (when "read aloud" is on).
  useEffect(() => {
    if (!st.playing || st.word !== 0 || spokenFor.current === st.sentence) return;
    spokenFor.current = st.sentence;
    if (voice) say(words.map((w) => w.text).join(' '), { rate: Math.max(0.7, Math.min(1.5, st.wpm / 140)), interrupt: true });
  }, [st.playing, st.word, st.sentence, voice]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!st.playing) { stopSpeaking(); spokenFor.current = -1; } }, [st.playing]);

  useEffect(() => { if (st.lastDir) whoosh(st.lastDir.dir === 'left' ? -1 : 1); }, [st.lastDir?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.phase === 'end') { fanfare(); confetti(240); } }, [st.phase]);

  const toggle = useCallback(() => { primeAudio(); dispatch({ type: st.playing ? 'pause' : 'play' }); }, [st.playing, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowRight') dispatch({ type: 'sentence', dir: 1 });
      else if (e.key === 'ArrowLeft') dispatch({ type: 'sentence', dir: -1 });
      else if (e.key === 'ArrowUp') dispatch({ type: 'wpm', wpm: st.wpm + 10 });
      else if (e.key === 'ArrowDown') dispatch({ type: 'wpm', wpm: st.wpm - 10 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.wpm, toggle, dispatch]);

  const locked = demoOver(st);
  const showArrow = st.lastDir && st.word > 0 && words[st.word - 1]?.dir;

  const settings = (
    <div className="toggle-row">
      <label htmlFor="lr-speed">Reading speed<small>Arrow up and down change it while you play</small></label>
      <span className="row-gap"><input id="lr-speed" type="range" min={60} max={200} step={10} value={st.wpm} onChange={(e) => dispatch({ type: 'wpm', wpm: Number(e.target.value) })} /><output>{st.wpm}</output></span>
    </div>
  );

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => { primeAudio(); dispatch({ type: 'start' }); }}
      onRestart={() => dispatch({ type: 'restart' })}
      lede="Flurry reads the story, you pass the gifts. Every time you hear LEFT or RIGHT, pass your gift that way! Turn on read-aloud to have the story read for you."
      nav={<nav className="seg" aria-label="Story"><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      settings={settings}
      demoNote={st.demoLimit !== null ? `Demo · ${Math.max(0, st.demoLimit - st.sentence)} sentences left` : null}
      end={{
        sticker: 'The end', title: <>Unwrap<br />your gift!</>,
        lede: `That was ${st.passes} passes! Whatever’s in your hands is yours to keep. Merry Christmas from Flurry!`,
        cast: ['snowman', 'gift', 'santa', 'penguin', 'elf'],
      }}
    >
      <div className="lr-stage">
        <div className="lr-head">
          <span className="lr-char"><Character name="snowman" mood={st.playing ? 'bounce' : 'idle'} /></span>
          <span className="hint">Passes so far: <b>{st.passes}</b></span>
          <span className="hint">Sentence {st.sentence + 1} of {SENTENCES.length}</span>
        </div>

        <div className="lr-story" aria-live="off">
          {st.sentence > 0 && <p className="lr-prev">{SENTENCES[st.sentence - 1].map((w) => w.text).join(' ')}</p>}
          <p className="lr-now" aria-label={words.map((w) => w.text).join(' ')}>
            {words.map((w, i) => (
              <span key={i} className={`${i < st.word ? 'read' : ''} ${i === st.word - 1 ? 'cur' : ''} ${w.dir ? `cue ${w.dir}` : ''}`}>{w.text} </span>
            ))}
          </p>
        </div>

        {showArrow && st.lastDir && (
          <div className={`lr-arrow ${st.lastDir.dir}`} key={st.lastDir.id} aria-hidden="true">
            <svg viewBox="0 0 200 100"><path d="M10 50 L70 10 L70 32 L190 32 L190 68 L70 68 L70 90 Z" /></svg>
            <b>Pass {st.lastDir.dir.toUpperCase()}!</b>
          </div>
        )}
        <p className="sr-only" aria-live="assertive">{showArrow && st.lastDir ? `Pass ${st.lastDir.dir}!` : ''}</p>

        {locked ? (
          <div className="bg-upsell">
            <p><b>That’s the {st.demoLimit}-sentence demo!</b> Unlock the whole story with the code in your Left Right PDF.</p>
            <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
          </div>
        ) : (
          <div className="tv-controls">
            <button className="tool-btn" aria-label="Previous sentence" onClick={() => dispatch({ type: 'sentence', dir: -1 })}><Icon name="back" /></button>
            <button className="big-btn" onClick={toggle}><Icon name={st.playing ? 'pause' : 'play'} size={28} /> {st.playing ? 'Pause' : st.word || st.sentence ? 'Keep reading' : 'Start the story'}</button>
            <button className="tool-btn" aria-label="Next sentence" onClick={() => dispatch({ type: 'sentence', dir: 1 })}><Icon name="next" /></button>
            <span className="lr-speed">
              <button className="pill-btn" aria-label="Slower" onClick={() => { bell(CHIME.small); dispatch({ type: 'wpm', wpm: st.wpm - 10 }); }}>Slower</button>
              <button className="pill-btn" aria-label="Faster" onClick={() => { bell(CHIME.small); dispatch({ type: 'wpm', wpm: st.wpm + 10 }); }}>Faster</button>
            </span>
          </div>
        )}
        {!voice && <p className="fine">Tip: turn on read-aloud (the speech bubble, top right) to have Flurry read the story.</p>}
      </div>
    </HostShell>
  );
}
