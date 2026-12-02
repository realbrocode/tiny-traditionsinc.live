'use client';
import { useEffect, useMemo, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import { bingoCard, FREE, winningLines, type Claim } from '@/lib/games/bingo';
import { BINGO_ART } from '@/lib/content';
import { BingoCardView } from '../ui/BingoCardView';
import { Character } from '../cast/Character';
import { Big } from './RollAndSwapPhone';
import { vibrate, fanfare, boop, pop } from '@/lib/audio';
import { confetti } from '@/lib/fx';

interface BingoView { game: 'bingo'; phase: 'intro' | 'play' | 'end'; called: string[]; latest: string | null; cards: Record<string, number>; claim: Claim | null; winners: string[]; demoOver: boolean }

export default function BingoPhone({ view, me, send, direct }: PhoneProps<BingoView>) {
  const cardNo = view.cards[me.id];
  const cells = useMemo(() => (cardNo ? bingoCard(cardNo) : []), [cardNo]);
  const key = `tt:daubs:${cardNo}:${me.id}`;
  const [daubs, setDaubs] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<null | boolean>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    try { setDaubs(new Set(JSON.parse(sessionStorage.getItem(key) || '[]'))); } catch { setDaubs(new Set()); }
  }, [key]);
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify([...daubs])); } catch { /* ignore */ } }, [key, daubs]);
  // A new game (nothing called) clears the daubs.
  useEffect(() => { if (view.called.length === 0) setDaubs(new Set()); }, [view.called.length]);

  useEffect(() => {
    if (!direct || direct.kind !== 'claim') return;
    setWaiting(false);
    setResult(Boolean(direct.ok));
    if (direct.ok) { fanfare(); confetti(160); vibrate([100, 60, 100, 60, 200]); } else { boop(); vibrate(200); }
    const t = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(t);
  }, [direct]);

  if (view.phase === 'intro') return <Big who="penguin" title="Get your card ready!" text="Pepper is about to call the first picture." />;
  if (!cardNo) return <Big who="penguin" title="Dealing your card…" text="One moment." />;

  const calledSet = new Set(view.called);
  const myLines = winningLines(cells, [...daubs].map((i) => cells[i]).filter((w) => w !== FREE));
  const iWon = view.winners.includes(me.id);

  return (
    <div className="bgp">
      <div className="bgp-latest" aria-live="polite">
        {view.latest ? (
          <>
            <span className="bgp-icon"><Character name={BINGO_ART[view.latest]} mood="hop" moodKey={view.latest} /></span>
            <div><small>Just called</small><b>{view.latest}</b></div>
          </>
        ) : <div><small>Waiting for the first call</small><b>Get ready!</b></div>}
      </div>

      <BingoCardView cells={cells} daubs={daubs} cardNo={cardNo} win={myLines}
        onTap={(i) => { pop(); vibrate(15); setDaubs((d) => { const n = new Set(d); if (n.has(i)) n.delete(i); else n.add(i); return n; }); }} />

      {view.phase === 'end' ? (
        <p className="phone-sub light">{iWon ? 'You won! Bingo champion!' : 'Game over. Thanks for playing!'}</p>
      ) : (
        <button className={`big-btn wide bingo-btn ${myLines.length ? 'ready' : ''}`} disabled={waiting || iWon}
          onClick={() => { vibrate(60); setWaiting(true); send({ type: 'claim' }); setTimeout(() => setWaiting(false), 5000); }}>
          {iWon ? 'You’ve got BINGO!' : waiting ? 'Checking…' : 'BINGO!'}
        </button>
      )}
      <p className="phone-sub light">Tap a picture when it’s called. {view.called.length} called so far{calledSet.size ? '' : ''}.</p>

      {result !== null && (
        <div className={`bgp-result ${result ? 'ok' : 'no'}`} role="alert">
          <span className="av"><Character name={result ? 'star' : 'penguin'} mood={result ? 'cheer' : 'gasp'} /></span>
          <b>{result ? 'BINGO!' : 'Not yet!'}</b>
          <span>{result ? 'Pepper checked your card. You win!' : 'Pepper checked: no full line yet. Keep daubing!'}</span>
        </div>
      )}
    </div>
  );
}
