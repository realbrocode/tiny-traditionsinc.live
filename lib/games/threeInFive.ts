// Three in Five: name three things in five seconds. The others judge. Harder mode asks for four.
import { THREE_IN_FIVE } from '../content';
import { mulberry32, shuffle } from '../rng';

export interface FPlayer { id: string; name: string; avatar: string }

export interface FiveState {
  phase: 'intro' | 'play' | 'end';
  seed: number;
  order: number[];
  pos: number;
  step: 'ready' | 'go' | 'judge' | 'result' | 'demo';
  roundId: number;
  need: 3 | 4;                       // items to name this round
  harder: boolean;                   // escalate to 4 after a streak of 3
  streak: number;
  shown: number;
  demoLimit: number | null;
  players: FPlayer[];
  spot: number;                      // index of the player on the spot (phones)
  judges: Record<string, boolean>;   // judgeId → thumbs up?
  lastOk: boolean | null;
  scores: Record<string, number>;    // phone players
  tally: { ok: number; miss: number }; // solo
}

export type FiveAction =
  | { type: 'start' }
  | { type: 'go' }
  | { type: 'stop' }
  | { type: 'judge'; judge: string; ok: boolean }
  | { type: 'verdict'; ok: boolean }
  | { type: 'next' }
  | { type: 'harder'; on: boolean }
  | { type: 'finish' }
  | { type: 'restart'; seed: number }
  | { type: 'unlock' }
  | { type: 'players'; players: FPlayer[] };

export function initFive(opts: { seed: number; demoLimit?: number | null }): FiveState {
  return {
    phase: 'intro', seed: opts.seed, order: shuffle(THREE_IN_FIVE.map((_, i) => i), mulberry32(opts.seed)), pos: 0, step: 'ready', roundId: 0,
    need: 3, harder: true, streak: 0, shown: 0, demoLimit: opts.demoLimit ?? null, players: [], spot: 0, judges: {}, lastOk: null, scores: {}, tally: { ok: 0, miss: 0 },
  };
}

export function prompt(st: FiveState): string { return THREE_IN_FIVE[st.order[st.pos % st.order.length]]; }
export function onSpot(st: FiveState): FPlayer | null { return st.players.length ? st.players[st.spot % st.players.length] : null; }
/** Everyone except the player on the spot. */
export function judgesOf(st: FiveState): FPlayer[] { const s = onSpot(st); return st.players.filter((p) => p.id !== s?.id); }

/** Majority of thumbs up wins; a tie goes to the player. Null until anyone has voted. */
export function judgeResult(st: FiveState): boolean | null {
  const v = Object.values(st.judges);
  if (!v.length) return null;
  const up = v.filter(Boolean).length;
  return up * 2 >= v.length;
}

function settle(st: FiveState, ok: boolean): FiveState {
  const s = onSpot(st);
  const scores = s && ok ? { ...st.scores, [s.id]: (st.scores[s.id] ?? 0) + st.need - 2 } : st.scores; // 1 point, 2 for a four
  const streak = ok ? st.streak + 1 : 0;
  return { ...st, step: 'result', lastOk: ok, streak, scores, tally: { ok: st.tally.ok + (ok ? 1 : 0), miss: st.tally.miss + (ok ? 0 : 1) } };
}

export function fiveReducer(st: FiveState, a: FiveAction): FiveState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', step: 'ready', shown: st.shown || 1, roundId: st.roundId + 1 };

    case 'go':
      if (st.step !== 'ready') return st;
      return { ...st, step: 'go', judges: {} };

    case 'stop':
      if (st.step !== 'go') return st;
      return { ...st, step: 'judge' };

    case 'judge': {
      if (st.step !== 'judge' && st.step !== 'go') return st;
      const s = onSpot(st);
      if (!st.players.some((p) => p.id === a.judge) || s?.id === a.judge) return st;
      return { ...st, judges: { ...st.judges, [a.judge]: a.ok } };
    }

    case 'verdict':
      if (st.step !== 'judge' && st.step !== 'go') return st;
      return settle(st, a.ok);

    case 'next': {
      if (st.step !== 'result') return st;
      if (st.demoLimit !== null && st.shown >= st.demoLimit) return { ...st, step: 'demo' };
      const need: 3 | 4 = st.harder && st.streak >= 3 ? 4 : 3;
      return {
        ...st, step: 'ready', pos: st.pos + 1, roundId: st.roundId + 1, shown: st.shown + 1, need, streak: need === 4 ? 0 : st.streak,
        spot: st.players.length ? (st.spot + 1) % st.players.length : 0, judges: {}, lastOk: null,
      };
    }

    case 'harder':
      return { ...st, harder: a.on, need: a.on ? st.need : 3 };

    case 'finish':
      return { ...st, phase: 'end' };

    case 'restart':
      return { ...initFive({ seed: a.seed, demoLimit: st.demoLimit }), phase: 'play', roundId: st.roundId + 1, shown: st.shown + 1, harder: st.harder, players: st.players };

    case 'unlock':
      return st.step === 'demo' ? { ...st, demoLimit: null, step: 'result' } : { ...st, demoLimit: null };

    case 'players': {
      const cur = onSpot(st);
      let spot = cur ? a.players.findIndex((p) => p.id === cur.id) : 0;
      if (spot < 0) spot = a.players.length ? st.spot % a.players.length : 0;
      const ids = new Set(a.players.map((p) => p.id));
      return { ...st, players: a.players, spot, judges: Object.fromEntries(Object.entries(st.judges).filter(([k]) => ids.has(k))) };
    }
  }
}
