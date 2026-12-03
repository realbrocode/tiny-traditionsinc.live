'use client';
import { useEffect, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { FiveView } from '../games/ThreeInFiveHost';
import { Big } from './RollAndSwapPhone';
import { Thumb } from '../ui/Thumb';
import { vibrate } from '@/lib/audio';

const WORDS = { 3: 'three', 4: 'four' } as const;

export default function ThreeInFivePhone({ view, me, send }: PhoneProps<FiveView>) {
  const [mine, setMine] = useState<boolean | null>(null);
  useEffect(() => setMine(null), [view.roundId]);
  useEffect(() => { if (view.step === 'go' && view.spotId === me.id) vibrate([80, 40, 80]); }, [view.step, view.spotId, me.id]);

  if (view.phase === 'intro') return <Big who="reindeer" title="On your marks!" text="Take turns naming things before Comet crosses the screen. Everyone else judges." />;
  const score = view.scores[me.id] ?? 0;
  if (view.phase === 'end') return <Big who="reindeer" title="Speedy work!" text={`You scored ${score}. Merry Christmas!`} />;
  if (view.step === 'demo') return <Big who="reindeer" title="Demo over" text="The host can unlock all 36 prompts with the code in the PDF." />;

  const onSpot = view.spotId === me.id;
  if (onSpot) {
    if (view.step === 'result') return <Big who={view.lastOk ? 'star' : 'reindeer'} title={view.lastOk ? 'Nailed it!' : 'So close!'} text={`Your score: ${score}.`} />;
    return <Big who="reindeer" title={view.step === 'go' ? 'GO GO GO!' : 'You’re on the spot!'} text={`Name ${WORDS[view.need]} ${view.prompt}${view.step === 'go' ? '!' : '. Wait for GO on the TV.'}`} />;
  }
  if (view.step === 'ready') return <Big who="snowman" title="Get ready to judge" text={`${view.spotName ?? 'The next player'} is on the spot: name ${WORDS[view.need]} ${view.prompt}.`} />;
  if (view.step === 'result') return <Big who={view.lastOk ? 'star' : 'snowman'} title={view.lastOk ? 'Nailed it!' : 'So close!'} text={`Your score: ${score}.`} />;

  const vote = (ok: boolean) => { vibrate(25); setMine(ok); send({ type: 'judge', ok }); };
  return (
    <div className="vote-phone">
      <p className="tvp-q"><small>Did {view.spotName} name {WORDS[view.need]}…</small>{view.prompt}?</p>
      <div className="judge-btns" role="radiogroup" aria-label="Your verdict">
        <button role="radio" aria-checked={mine === true} className={`judge up ${mine === true ? 'on' : ''} ${mine === false ? 'dim' : ''}`} onClick={() => vote(true)}><Thumb up size="64px" /><b>Yes!</b></button>
        <button role="radio" aria-checked={mine === false} className={`judge down ${mine === false ? 'on' : ''} ${mine === true ? 'dim' : ''}`} onClick={() => vote(false)}><Thumb size="64px" /><b>Nope</b></button>
      </div>
      <p className="tvp-status">{mine === null ? 'Be fair. Be festive.' : 'Vote in! You can switch until everyone votes.'}</p>
    </div>
  );
}
