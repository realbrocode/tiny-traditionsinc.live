import { FREE } from '@/lib/games/bingo';
import { BINGO_ART } from '@/lib/content';
import { Character } from '../cast/Character';

const COLS = ['B', 'I', 'N', 'G', 'O'];

/** A 5×5 picture-bingo card, matching the printable layout. Used for "check card" and on phones. */
export function BingoCardView({ cells, called, daubs, onTap, win, cardNo, compact }: {
  cells: string[];
  called?: Set<string>;
  daubs?: Set<number>;
  onTap?: (i: number) => void;
  win?: number[][];
  cardNo?: number;
  compact?: boolean;
}) {
  const winCells = new Set((win ?? []).flat());
  return (
    <div className={`bcard ${compact ? 'compact' : ''}`}>
      {cardNo !== undefined && <div className="bcard-label">Card {String(cardNo).padStart(2, '0')}</div>}
      <div className="bcard-grid" role="grid" aria-label={cardNo ? `Bingo card ${cardNo}` : 'Bingo card'}>
        {COLS.map((c, i) => <div key={c} className={`bcard-head h${i}`} role="columnheader">{c}</div>)}
        {cells.map((w, i) => {
          const free = w === FREE;
          const isCalled = free || called?.has(w);
          const daubed = free || daubs?.has(i);
          const cls = ['bcell', free && 'free', isCalled && called && 'called', daubed && daubs && 'daubed', winCells.has(i) && 'win'].filter(Boolean).join(' ');
          const body = (
            <>
              <span className="bicon"><Character name={free ? 'star' : BINGO_ART[w]} mood="still" /></span>
              <span className="bword">{free ? 'FREE' : w}</span>
              {daubs && daubed && !free && <span className="daub" aria-hidden="true" />}
            </>
          );
          return onTap && !free ? (
            <button key={i} className={cls} role="gridcell" aria-pressed={!!daubed} onClick={() => onTap(i)}>{body}</button>
          ) : (
            <div key={i} className={cls} role="gridcell" aria-label={`${free ? 'Free space' : w}${isCalled && called ? ', called' : ''}`}>{body}</div>
          );
        })}
      </div>
    </div>
  );
}
