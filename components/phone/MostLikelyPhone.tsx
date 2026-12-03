'use client';
import { useEffect, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { MLTView } from '../games/MostLikelyHost';
import { Character } from '../cast/Character';
import { Big } from './RollAndSwapPhone';
import { vibrate } from '@/lib/audio';
import type { SvgName } from '@/lib/svg.generated';

export default function MostLikelyPhone({ view, me, send }: PhoneProps<MLTView>) {
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => setMine(null), [view.roundId]);

  if (view.phase === 'intro') return <Big who="gingerbread" title="Get ready to point!" text="When a prompt pops up, vote for who’s most likely to do it. Votes are secret." />;
  if (view.phase === 'end') return <Big who="reindeer" title="That’s a wrap!" text="No hard feelings. Merry Christmas!" />;
  if (view.step === 'demo') return <Big who="gingerbread" title="Demo over" text="The host can unlock every prompt with the code in the PDF." />;

  if (view.step === 'reveal') {
    const myVotes = view.tally?.[me.id] ?? 0;
    const iWon = view.leaders.includes(me.id);
    if (!view.tally) return <Big who="gingerbread" title="Drumroll…" text="Watch the TV!" />;
    return <Big who={iWon ? 'star' : 'gingerbread'} title={iWon ? 'It’s you!' : myVotes ? `${myVotes} vote${myVotes > 1 ? 's' : ''} for you` : 'Safe this time!'}
      text={iWon ? `Everyone thinks you’re most likely to ${view.prompt}. Explain yourself!` : 'Watch the TV for the verdict.'} />;
  }

  return (
    <div className="vote-phone">
      <p className="tvp-q"><small>Who’s most likely to…</small>{view.prompt}?</p>
      <div className="vote-list" role="radiogroup" aria-label="Vote for a player">
        {view.players.map((p) => (
          <button key={p.id} role="radio" aria-checked={mine === p.id} className={mine === p.id ? 'on' : ''}
            onClick={() => { vibrate(25); setMine(p.id); send({ type: 'vote', choice: p.id }); }}>
            <span className="av"><Character name={p.avatar as SvgName} mood={mine === p.id ? 'hop' : 'still'} moodKey={mine ?? ''} /></span>
            <b>{p.id === me.id ? `${p.name} (me)` : p.name}</b>
          </button>
        ))}
      </div>
      <p className="phone-sub light" aria-live="polite">{mine ? 'Vote in! You can change it until the reveal.' : 'Tap a name. Your vote is secret.'} {view.voted.length}/{view.players.length} voted.</p>
    </div>
  );
}
