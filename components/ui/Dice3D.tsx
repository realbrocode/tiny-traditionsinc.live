'use client';
import { useRef } from 'react';
import { FACE_ROT } from '@/lib/games/rollAndSwap';

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[27, 27], [50, 50], [73, 73]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

/** A real CSS 3D die. Every new rollId spins it at least two full turns and lands on `face`. */
export function Dice3D({ face, rollId, label }: { face: number | null; rollId: number; label?: string }) {
  const rot = useRef({ x: -18, y: 24, id: 0 });
  if (face && rollId !== rot.current.id) {
    const [x, y] = FACE_ROT[face];
    const r = rot.current;
    r.x = Math.ceil(r.x / 360) * 360 + 720 + 360 * (rollId % 2) + x;
    r.y = Math.ceil(r.y / 360) * 360 + 720 + y;
    r.id = rollId;
  }
  return (
    <div className="dice-stage" role="img" aria-label={label ?? (face ? `Die showing ${face}` : 'Die')}>
      <div className="cube" style={{ transform: `rotateX(${rot.current.x}deg) rotateY(${rot.current.y}deg)` }}>
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <div key={f} className={`face f${f}`}>
            {PIPS[f].map(([l, t], i) => <i key={i} style={{ left: `${l}%`, top: `${t}%` }} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
