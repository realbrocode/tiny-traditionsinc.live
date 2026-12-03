'use client';
import { useEffect, useState } from 'react';
import { tick, bell, CHIME } from '@/lib/audio';
import { say } from '@/lib/speech';

/** "3… 2… 1… POINT!" Calls onDone once the final word has had its moment. */
export function Countdown({ word, onDone }: { word: string; onDone: () => void }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    if (n > 0) { tick(n === 1); say(String(n), { interrupt: true }); }
    else { bell(CHIME.big); say(word, { interrupt: true }); }
    const t = setTimeout(() => (n > 0 ? setN(n - 1) : onDone()), n > 0 ? 850 : 1600);
    return () => clearTimeout(t);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="countdown" role="timer" aria-live="assertive">
      <span key={n} className={n === 0 ? 'word' : ''}>{n > 0 ? n : word}</span>
    </div>
  );
}
