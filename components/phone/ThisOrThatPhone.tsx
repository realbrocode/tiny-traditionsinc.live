'use client';
import { useEffect, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { ToTView } from '../games/ThisOrThatHost';
import { Big } from './RollAndSwapPhone';
import { vibrate } from '@/lib/audio';

export default function ThisOrThatPhone({ view, send }: PhoneProps<ToTView>) {
  const [mine, setMine] = useState<'this' | 'that' | null>(null);
  useEffect(() => setMine(null), [view.roundId]);

  if (view.phase === 'intro') return <Big who="penguin" title="Pick a side!" text="Two choices will pop up. Tap the one you love." />;
  if (view.phase === 'end') return <Big who="penguin" title="That’s that!" text="Great debating. Merry Christmas!" />;
  if (view.step === 'demo') return <Big who="penguin" title="Demo over" text="The host can unlock every matchup with the code in the PDF." />;

  const revealed = view.step === 'reveal';
  const defend = revealed && mine !== null && view.minority === mine;
  return (
    <div className="vote-phone">
      <div className="tot-btns" role="radiogroup" aria-label="Pick a side">
        {(['this', 'that'] as const).map((side, i) => (
          <button key={side} role="radio" aria-checked={mine === side} disabled={revealed}
            className={`tot-btn ${side} ${mine === side ? 'on' : ''} ${mine && mine !== side ? 'dim' : ''}`}
            onClick={() => { vibrate(25); setMine(side); send({ type: 'vote', choice: side }); }}>
            <small>{side === 'this' ? 'This' : 'That'}</small>{view.pair[i]}
            {revealed && <span className="n">{view.tally[side]}</span>}
          </button>
        ))}
      </div>
      <p className="tvp-status" aria-live="polite">
        {!revealed && (mine ? 'Locked in! You can switch until the reveal.' : 'Tap your pick.')}
        {revealed && (defend ? 'You’re in the minority. Defend your choice!' : mine ? 'Watch the TV!' : 'Missed that one!')}
      </p>
    </div>
  );
}
