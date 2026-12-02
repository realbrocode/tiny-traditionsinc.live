import { describe, expect, it } from 'vitest';
import { bingoCard, FREE, winningLines, hasBingo, callsToGo, initBingo, bingoReducer, called, canDraw, callOrder, PRINTED_CARDS } from './bingo';
import { BINGO_WORDS, BINGO_ART } from '../content';
import { SVG } from '../svg.generated';

describe('Bingo cards', () => {
  it('every word has an illustration', () => {
    for (const w of BINGO_WORDS) expect(SVG[BINGO_ART[w]], w).toBeTruthy();
  });

  it('a card has 24 different words with FREE in the centre', () => {
    const c = bingoCard(7);
    expect(c).toHaveLength(25);
    expect(c[12]).toBe(FREE);
    expect(new Set(c).size).toBe(25);
    for (const w of c) if (w !== FREE) expect(BINGO_WORDS).toContain(w);
  });

  it('is deterministic: card 17 is always card 17 (printables depend on this)', () => {
    expect(bingoCard(17)).toEqual(bingoCard(17));
    expect(bingoCard(1)).not.toEqual(bingoCard(2));
  });

  it('pins the algorithm with a snapshot of card 1', () => {
    expect(bingoCard(1)).toMatchSnapshot();
  });

  it('the 30 printed cards are all different', () => {
    const keys = new Set(Array.from({ length: PRINTED_CARDS }, (_, i) => bingoCard(i + 1).join('|')));
    expect(keys.size).toBe(PRINTED_CARDS);
  });

  it('detects rows, columns and diagonals, with FREE counting', () => {
    const c = bingoCard(3);
    expect(winningLines(c, [])).toEqual([]);
    expect(winningLines(c, [c[0], c[1], c[2], c[3], c[4]])).toHaveLength(1);
    expect(winningLines(c, [c[2], c[7], c[17], c[22]])).toHaveLength(1); // middle column uses FREE
    expect(winningLines(c, [c[0], c[6], c[18], c[24]])).toHaveLength(1); // diagonal
    expect(callsToGo(c, [c[0], c[6], c[18]])).toBe(1);
  });
});

describe('Bingo caller', () => {
  const players = [{ id: 'a', name: 'Ann', avatar: 'elf' }, { id: 'b', name: 'Ben', avatar: 'star' }];

  it('draws in the seeded order and stops at the demo limit', () => {
    let s = bingoReducer(initBingo({ seed: 42, demoLimit: 10 }), { type: 'start' });
    for (let i = 0; i < 12; i++) s = bingoReducer(s, { type: 'draw' });
    expect(s.drawn).toBe(10);
    expect(called(s)).toEqual(callOrder(42).slice(0, 10));
    expect(canDraw(s)).toBe(false);
    s = bingoReducer(s, { type: 'unlock' });
    expect(canDraw(s)).toBe(true);
  });

  it('gives players unique card numbers starting at 1 and keeps them on rejoin', () => {
    let s = bingoReducer(initBingo({ seed: 1 }), { type: 'players', players });
    expect(s.cards).toEqual({ a: 1, b: 2 });
    s = bingoReducer(s, { type: 'players', players: [players[1]] });
    s = bingoReducer(s, { type: 'players', players: [{ id: 'c', name: 'Cy', avatar: 'mug' }, ...players] });
    expect(s.cards).toEqual({ b: 2, c: 1, a: 3 });
  });

  it('verifies claims: false claims are rejected, real ones win', () => {
    let s = bingoReducer(bingoReducer(initBingo({ seed: 9 }), { type: 'start' }), { type: 'players', players });
    s = bingoReducer(s, { type: 'claim', playerId: 'a' });
    expect(s.claims.at(-1)?.ok).toBe(false);
    for (let i = 0; i < 45 && !hasBingo(s.cards.a, called(s)); i++) s = bingoReducer(s, { type: 'draw' });
    s = bingoReducer(s, { type: 'claim', playerId: 'a' });
    expect(s.claims.at(-1)?.ok).toBe(true);
    expect(s.winners).toEqual(['a']);
  });
});
