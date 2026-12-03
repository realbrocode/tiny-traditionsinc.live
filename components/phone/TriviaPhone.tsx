'use client';
import { useEffect, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { TriviaView } from '../games/TriviaHost';
import { LETTERS } from '@/lib/games/trivia';
import { Big } from './RollAndSwapPhone';
import { vibrate, ding, boop } from '@/lib/audio';

export default function TriviaPhone({ view, me, send }: PhoneProps<TriviaView>) {
  const key = `tt:trivia:${view.askId}:${me.id}`;
  const [mine, setMine] = useState<number | null>(null);

  // Remember my pick for this question (survives a phone refresh).
  useEffect(() => {
    try { const v = sessionStorage.getItem(key); setMine(v === null ? null : Number(v)); } catch { setMine(null); }
  }, [key]);

  const revealed = view.correct !== null;
  const got = view.points[me.id];
  useEffect(() => {
    if (!revealed || mine === null) return;
    if (mine === view.correct) { ding(); vibrate([60, 40, 60]); } else { boop(); vibrate(200); }
  }, [revealed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (view.phase === 'intro') return <Big who="gingerbread" title="Get ready!" text="Nutmeg is warming up the studio lights. Questions will pop up here." />;
  const rank = view.rank.indexOf(me.id) + 1;
  const score = view.scores[me.id] ?? 0;
  if (view.phase === 'end') return <Big who={rank === 1 ? 'star' : 'gingerbread'} title={rank === 1 ? 'You won!' : `You came #${rank}`} text={`Final score: ${score}. Thanks for playing!`} />;
  if (view.step === 'demo') return <Big who="gingerbread" title="Demo over" text="The host can unlock the full 40 questions with the code in the PDF." />;
  if (view.step === 'break') return <Big who="gingerbread" title="Half time!" text={`You’re #${rank} with ${score} points. Round 2 is coming up.`} />;

  const pick = (i: number) => {
    if (mine !== null || revealed) return;
    vibrate(25);
    setMine(i);
    try { sessionStorage.setItem(key, String(i)); } catch { /* ignore */ }
    send({ type: 'answer', choice: i });
  };

  const right = revealed && mine === view.correct;
  return (
    <div className="tvp">
      <div className="rsp-round">Round {view.round + 1} · Question {view.qNo}</div>
      <p className="tvp-q">{view.question}</p>
      <div className="tvp-grid" role="group" aria-label="Your answer">
        {view.choices.map((c, i) => (
          <button key={i} className={`tvp-btn a${i} ${mine === i ? 'mine' : ''} ${revealed && i === view.correct ? 'ok' : ''} ${(mine !== null && mine !== i) || (revealed && i !== view.correct) ? 'dim' : ''}`}
            onClick={() => pick(i)} disabled={revealed || (mine !== null && mine !== i)} aria-pressed={mine === i}>
            <span className="letter">{LETTERS[i]}</span>
            <span className="txt">{c}</span>
          </button>
        ))}
      </div>
      <p className="tvp-status" aria-live="polite">
        {!revealed && (mine === null ? 'Tap your answer. Faster scores more!' : 'Locked in! Watch the TV.')}
        {revealed && (mine === null ? 'Too slow this time!' : right ? <>Correct! <b>+{got ?? 0}</b></> : 'Not quite!')}
      </p>
      <p className="phone-sub light">Score {score}{rank ? ` · #${rank} of ${view.rank.length}` : ''}</p>
    </div>
  );
}
