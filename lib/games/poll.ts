// Shared voting engine for Most Likely To (vote for a player) and This or That (pick a side).
import { mulberry32, shuffle } from '../rng';

export interface PPlayer { id: string; name: string; avatar: string }
export type PollKind = 'mlt' | 'tot';
export const SIDES = ['this', 'that'] as const;

export interface PollState {
  kind: PollKind;
  phase: 'intro' | 'play' | 'end';
  seed: number;
  order: number[];             // prompt indices in play order
  pos: number;                 // index into order
  step: 'vote' | 'reveal' | 'demo';
  roundId: number;
  shown: number;               // prompts shown this game (demo limit)
  demoLimit: number | null;
  players: PPlayer[];
  votes: Record<string, string>;     // voterId → choice (player id, or 'this' / 'that')
  manual: Record<string, number>;    // hand counts entered on the host (This or That solo)
  history: { prompt: number; tally: Record<string, number> }[];
}

export type PollAction =
  | { type: 'start' }
  | { type: 'vote'; voter: string; choice: string }
  | { type: 'bump'; choice: string; delta: number }
  | { type: 'reveal' }
  | { type: 'next' }
  | { type: 'finish' }
  | { type: 'restart'; seed: number }
  | { type: 'unlock' }
  | { type: 'players'; players: PPlayer[] };

export function initPoll(opts: { kind: PollKind; count: number; seed: number; demoLimit?: number | null }): PollState {
  return {
    kind: opts.kind, phase: 'intro', seed: opts.seed, order: shuffle(Array.from({ length: opts.count }, (_, i) => i), mulberry32(opts.seed)),
    pos: 0, step: 'vote', roundId: 0, shown: 0, demoLimit: opts.demoLimit ?? null, players: [], votes: {}, manual: {}, history: [],
  };
}

export function promptIndex(st: PollState): number { return st.order[st.pos]; }

function validChoice(st: PollState, choice: string): boolean {
  return st.kind === 'tot' ? (SIDES as readonly string[]).includes(choice) : st.players.some((p) => p.id === choice);
}

/** Votes plus any hand counts, per choice. */
export function tally(st: PollState): Record<string, number> {
  const t: Record<string, number> = { ...st.manual };
  for (const c of Object.values(st.votes)) t[c] = (t[c] ?? 0) + 1;
  return t;
}

/** The choice(s) with the most votes. Empty when nobody voted. */
export function leaders(t: Record<string, number>): string[] {
  const max = Math.max(0, ...Object.values(t));
  return max ? Object.keys(t).filter((k) => t[k] === max) : [];
}

/** This or That: the side with fewer votes has to defend it. Null on a tie or a clean sweep. */
export function minority(t: Record<string, number>): 'this' | 'that' | null {
  const a = t.this ?? 0, b = t.that ?? 0;
  if (a === b || a === 0 || b === 0) return null;
  return a < b ? 'this' : 'that';
}

function show(st: PollState, pos: number): PollState {
  if (st.demoLimit !== null && st.shown >= st.demoLimit) return { ...st, step: 'demo' };
  return { ...st, phase: 'play', pos, step: 'vote', roundId: st.roundId + 1, shown: st.shown + 1, votes: {}, manual: {} };
}

export function pollReducer(st: PollState, a: PollAction): PollState {
  switch (a.type) {
    case 'start':
      return show({ ...st, phase: 'play' }, st.pos);

    case 'vote':
      if (st.phase !== 'play' || st.step !== 'vote') return st;
      if (!st.players.some((p) => p.id === a.voter) || !validChoice(st, a.choice)) return st;
      return { ...st, votes: { ...st.votes, [a.voter]: a.choice } };

    case 'bump': {
      if (st.step !== 'vote' || !validChoice(st, a.choice)) return st;
      const n = Math.max(0, Math.min(99, (st.manual[a.choice] ?? 0) + a.delta));
      return { ...st, manual: { ...st.manual, [a.choice]: n } };
    }

    case 'reveal':
      if (st.step !== 'vote' || st.phase !== 'play') return st;
      return { ...st, step: 'reveal', history: [...st.history.slice(-49), { prompt: promptIndex(st), tally: tally(st) }] };

    case 'next': {
      if (st.step === 'demo') return st;
      const pos = st.pos + 1;
      if (pos >= st.order.length) return { ...st, phase: 'end' };
      return show(st, pos);
    }

    case 'finish':
      return { ...st, phase: 'end' };

    case 'restart':
      return { ...initPoll({ kind: st.kind, count: st.order.length, seed: a.seed, demoLimit: st.demoLimit }), shown: st.shown, players: st.players };

    case 'unlock':
      return { ...st, demoLimit: null, step: st.step === 'demo' ? 'reveal' : st.step };

    case 'players': {
      // Drop votes for or by players who left.
      const ids = new Set(a.players.map((p) => p.id));
      const votes = Object.fromEntries(Object.entries(st.votes).filter(([v, c]) => ids.has(v) && (st.kind === 'tot' || ids.has(c))));
      // Once phones are in, hand counts from solo play no longer apply.
      return { ...st, players: a.players, votes, manual: a.players.length ? {} : st.manual };
    }
  }
}

/** Most Likely To end screen: who "won" the most prompts. */
export function mltAwards(st: PollState): { id: string; wins: number }[] {
  const wins: Record<string, number> = {};
  for (const h of st.history) for (const id of leaders(h.tally)) wins[id] = (wins[id] ?? 0) + 1;
  return Object.entries(wins).map(([id, w]) => ({ id, wins: w })).sort((a, b) => b.wins - a.wins);
}
