// Bingo LIVE: seeded picture-bingo cards (the printable Card 01–30 use this exact function),
// a seeded call order, and claim checking.
import { BINGO_WORDS } from '../content';
import { hashString, mulberry32, shuffle } from '../rng';

export const FREE = 'FREE';
export const PRINTED_CARDS = 30;
/** Version tag baked into the card seed. Changing it changes every card, so don't (printables depend on it). */
const CARD_SEED_PREFIX = 'tiny-traditions/bingo/v1/card/';

/**
 * Card N (1-based): shuffle all words with a seed derived from N, take the first 24,
 * put FREE in the centre. Returns 25 cells in row-major order (B I N G O columns).
 */
export function bingoCard(n: number, words: readonly string[] = BINGO_WORDS): string[] {
  if (!Number.isInteger(n) || n < 1) throw new Error('Card numbers start at 1');
  const picked = shuffle(words, mulberry32(hashString(CARD_SEED_PREFIX + n))).slice(0, 24);
  return [...picked.slice(0, 12), FREE, ...picked.slice(12)];
}

export const LINES: number[][] = (() => {
  const L: number[][] = [];
  for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) L.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return L;
})();

/** Every complete line on the card, given what has been called. */
export function winningLines(cells: string[], called: Iterable<string>): number[][] {
  const set = new Set(called);
  return LINES.filter((line) => line.every((i) => cells[i] === FREE || set.has(cells[i])));
}

export function hasBingo(cardNo: number, called: Iterable<string>): boolean {
  return winningLines(bingoCard(cardNo), called).length > 0;
}

/** Fewest more calls a card needs for a line (0 = bingo). Handy for "close!" hints. */
export function callsToGo(cells: string[], called: Iterable<string>): number {
  const set = new Set(called);
  return Math.min(...LINES.map((line) => line.filter((i) => cells[i] !== FREE && !set.has(cells[i])).length));
}

// ---------------- Host reducer ----------------

export interface BingoPlayer { id: string; name: string; avatar: string }
export interface Claim { id: number; playerId: string; name: string; card: number; ok: boolean; lines: number[][] }

export interface BingoState {
  phase: 'intro' | 'play' | 'end';
  seed: number;
  order: string[];       // full call order for this game
  drawn: number;         // how many of `order` have been called
  drawId: number;
  auto: boolean;
  autoSec: number;
  demoLimit: number | null;
  players: BingoPlayer[];
  cards: Record<string, number>;   // playerId → card number
  claims: Claim[];
  winners: string[];               // playerIds, in order
}

export type BingoAction =
  | { type: 'start' }
  | { type: 'draw' }
  | { type: 'auto'; on: boolean }
  | { type: 'autoSec'; sec: number }
  | { type: 'restart'; seed: number }
  | { type: 'finish' }
  | { type: 'unlock' }
  | { type: 'players'; players: BingoPlayer[] }
  | { type: 'claim'; playerId: string };

export function callOrder(seed: number, words: readonly string[] = BINGO_WORDS): string[] {
  return shuffle(words, mulberry32(seed));
}

export function initBingo(opts: { seed: number; demoLimit?: number | null }): BingoState {
  return {
    phase: 'intro', seed: opts.seed, order: callOrder(opts.seed), drawn: 0, drawId: 0, auto: false, autoSec: 12,
    demoLimit: opts.demoLimit ?? null, players: [], cards: {}, claims: [], winners: [],
  };
}

export function called(st: BingoState): string[] {
  return st.order.slice(0, st.drawn);
}

export function latest(st: BingoState): string | null {
  return st.drawn ? st.order[st.drawn - 1] : null;
}

export function canDraw(st: BingoState): boolean {
  if (st.phase !== 'play' || st.drawn >= st.order.length) return false;
  return st.demoLimit === null || st.drawn < st.demoLimit;
}

/** Give each new player the lowest free card number (printed cards first, then 31+). */
function assignCards(cards: Record<string, number>, players: BingoPlayer[]): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>();
  for (const p of players) if (cards[p.id]) { out[p.id] = cards[p.id]; used.add(cards[p.id]); }
  let n = 1;
  for (const p of players) {
    if (out[p.id]) continue;
    while (used.has(n)) n++;
    out[p.id] = n; used.add(n);
  }
  return out;
}

export function bingoReducer(st: BingoState, a: BingoAction): BingoState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play' };
    case 'draw':
      if (!canDraw(st)) return { ...st, auto: false };
      return { ...st, drawn: st.drawn + 1, drawId: st.drawId + 1 };
    case 'auto':
      return { ...st, auto: a.on && canDraw(st) };
    case 'autoSec':
      return { ...st, autoSec: Math.max(5, Math.min(60, Math.round(a.sec))) };
    case 'restart':
      return { ...initBingo({ seed: a.seed, demoLimit: st.demoLimit }), phase: 'play', players: st.players, cards: st.cards, autoSec: st.autoSec };
    case 'finish':
      return { ...st, phase: 'end', auto: false };
    case 'unlock':
      return { ...st, demoLimit: null };
    case 'players':
      return { ...st, players: a.players, cards: assignCards(st.cards, a.players) };
    case 'claim': {
      const p = st.players.find((x) => x.id === a.playerId);
      const card = st.cards[a.playerId];
      if (!p || !card) return st;
      const lines = winningLines(bingoCard(card), called(st));
      const ok = lines.length > 0;
      const claim: Claim = { id: (st.claims.at(-1)?.id ?? 0) + 1, playerId: p.id, name: p.name, card, ok, lines };
      const winners = ok && !st.winners.includes(p.id) ? [...st.winners, p.id] : st.winners;
      return { ...st, claims: [...st.claims.slice(-19), claim], winners, auto: ok ? false : st.auto };
    }
  }
}
