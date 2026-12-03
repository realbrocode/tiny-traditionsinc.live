// Shared voting engine for Most Likely To (vote for a player) and This or That (pick a side).
import { mulberry32, shuffle } from '../rng';
import { MOST_LIKELY_TO, THIS_OR_THAT } from '../content';

export interface PPlayer { id: string; name: string; avatar: string }
export type PollKind = 'mlt' | 'tot';
export const SIDES = ['this', 'that'] as const;

export interface PollState {
  kind: PollKind;
  phase: 'intro' | 'play' | 'end';
  seed: number;
  order: number[];             // deck indices in play order (custom items first in the deck, then ours)
  custom: (string | [string, string])[];   // the family's own prompts, snapshotted when the game starts
  ours: number;                // how many of our prompts are in the deck
  onlyMine: boolean;
  names: string[];             // family names from the studio (solo Most Likely To)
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
  | { type: 'pick'; name: string }
  | { type: 'restart'; seed: number; custom?: PollState['custom']; onlyMine?: boolean; names?: string[] }
  | { type: 'unlock' }
  | { type: 'players'; players: PPlayer[] };

export interface PollInit { kind: PollKind; count: number; seed: number; demoLimit?: number | null; custom?: PollState['custom']; onlyMine?: boolean; names?: string[] }

/** One of ours, one of yours, … so family prompts turn up early (even in the demo). */
export function interleave(mine: number[], ours: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(mine.length, ours.length); i++) {
    if (i < mine.length) out.push(mine[i]);
    if (i < ours.length) out.push(ours[i]);
  }
  return out;
}

export function initPoll(opts: PollInit): PollState {
  const custom = opts.custom ?? [];
  const c = custom.length;
  const onlyMine = Boolean(opts.onlyMine) && c > 0;
  const rng = mulberry32(opts.seed);
  const mine = shuffle(Array.from({ length: c }, (_, i) => i), rng);
  const ours = onlyMine ? [] : shuffle(Array.from({ length: opts.count }, (_, i) => c + i), rng);
  return {
    kind: opts.kind, phase: 'intro', seed: opts.seed, order: interleave(mine, ours), custom, ours: opts.count, onlyMine, names: opts.names ?? [],
    pos: 0, step: 'vote', roundId: 0, shown: 0, demoLimit: opts.demoLimit ?? null, players: [], votes: {}, manual: {}, history: [],
  };
}

export function promptIndex(st: PollState): number { return st.order[st.pos]; }

/** True when a deck index is one of the family's own prompts. */
export function isCustom(st: PollState, i: number): boolean { return i < st.custom.length; }

/** Most Likely To prompt text (the ending: "lose Grandpa's glasses"). */
export function mltPrompt(st: PollState, i = promptIndex(st)): string {
  return isCustom(st, i) ? String(st.custom[i]) : MOST_LIKELY_TO[i - st.custom.length] ?? '';
}

/** This or That pair. */
export function totPair(st: PollState, i = promptIndex(st)): [string, string] {
  const c = st.custom[i];
  return isCustom(st, i) && Array.isArray(c) ? c : THIS_OR_THAT[i - st.custom.length] ?? ['', ''];
}

/** Solo Most Likely To: a family name picked as the winner is stored as `name:<Name>`. */
export const NAME_PREFIX = 'name:';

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

    case 'pick': {
      // Solo Most Likely To with family names: tap who got the most fingers. Tap again to undo.
      if (st.kind !== 'mlt' || st.players.length || st.step !== 'reveal' || !st.names.includes(a.name) || !st.history.length) return st;
      const id = NAME_PREFIX + a.name;
      const manual = st.manual[id] ? {} : { [id]: 1 };
      const history = [...st.history.slice(0, -1), { ...st.history[st.history.length - 1], tally: manual }];
      return { ...st, manual, history };
    }

    case 'restart':
      return {
        ...initPoll({
          kind: st.kind, count: st.ours, seed: a.seed, demoLimit: st.demoLimit,
          custom: a.custom ?? st.custom, onlyMine: a.onlyMine ?? st.onlyMine, names: a.names ?? st.names,
        }),
        shown: st.shown, players: st.players,
      };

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
