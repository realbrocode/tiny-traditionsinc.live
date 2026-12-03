// Treasure Hunt helper: a setup checklist for grown-ups, then clue-by-clue play for the kids.
import { TREASURE_HUNT } from '../content';

export interface HuntState {
  phase: 'intro' | 'play' | 'end';
  mode: 'setup' | 'hunt';
  count: number;              // how many clues to use
  hidden: boolean[];          // setup checklist
  clue: number;               // clue the kids are reading now
  found: number;              // clues found
  foundId: number;
  demoLimit: number | null;
}

export type HuntAction =
  | { type: 'start' }
  | { type: 'hide'; clue: number; on: boolean }
  | { type: 'count'; count: number }
  | { type: 'hunt' }
  | { type: 'setup' }
  | { type: 'found' }
  | { type: 'back' }
  | { type: 'finish' }
  | { type: 'restart' }
  | { type: 'unlock' };

export function initHunt(opts: { demoLimit?: number | null } = {}): HuntState {
  return { phase: 'intro', mode: 'setup', count: TREASURE_HUNT.length, hidden: TREASURE_HUNT.map(() => false), clue: 0, found: 0, foundId: 0, demoLimit: opts.demoLimit ?? null };
}

/** Clues in play, after the demo limit. */
export function playable(st: HuntState): number {
  return st.demoLimit === null ? st.count : Math.min(st.count, st.demoLimit);
}

/**
 * The kids start with clue 1. Each clue's riddle points to its `hide_at` spot, which is where the
 * next clue waits. The last riddle points to the treasure. One checklist line per clue in play.
 */
export function setupList(count: number): { text: string; spot: string }[] {
  return TREASURE_HUNT.slice(0, count).map((c, i) => ({
    text: i + 1 < count ? `Hide clue ${i + 2} at` : 'Hide the treasure at',
    spot: c.hide_at,
  }));
}

export function huntReducer(st: HuntState, a: HuntAction): HuntState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play' };
    case 'hide':
      if (a.clue < 0 || a.clue >= st.hidden.length) return st;
      return { ...st, hidden: st.hidden.map((h, i) => (i === a.clue ? a.on : h)) };
    case 'count':
      return { ...st, count: Math.max(2, Math.min(TREASURE_HUNT.length, Math.floor(a.count))) };
    case 'hunt':
      return { ...st, mode: 'hunt', clue: 0, found: 0 };
    case 'setup':
      return { ...st, mode: 'setup' };
    case 'found': {
      if (st.mode !== 'hunt') return st;
      const found = st.found + 1;
      if (found >= playable(st)) return { ...st, found, foundId: st.foundId + 1, phase: 'end' };
      return { ...st, found, clue: st.clue + 1, foundId: st.foundId + 1 };
    }
    case 'back':
      return st.clue > 0 ? { ...st, clue: st.clue - 1, found: Math.max(0, st.found - 1) } : st;
    case 'finish':
      return { ...st, phase: 'end' };
    case 'restart':
      return { ...st, phase: 'play', mode: 'setup', clue: 0, found: 0, hidden: st.hidden.map(() => false) };
    case 'unlock':
      return { ...st, demoLimit: null };
  }
}
