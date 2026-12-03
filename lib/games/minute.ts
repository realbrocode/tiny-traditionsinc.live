// 60 Second Challenges: build a lineup (or spin for a random game), run each on a 60s timer,
// and keep score for up to 4 teams.
import { MINUTE_CHALLENGES } from '../content';

export interface Contestant { id: string; name: string }
export const MAX_TEAMS = 4;

export interface MinuteState {
  phase: 'intro' | 'play' | 'end';
  lineup: number[];                 // challenge indices, in play order
  pos: number;                      // index into lineup
  step: 'lineup' | 'card' | 'run' | 'score' | 'demo';
  runId: number;
  timerSec: number;
  left: number;                     // seconds left on the clock
  running: boolean;
  contestants: Contestant[];
  /** scores[challengeIndex][contestantId] = points for that challenge */
  scores: Record<number, Record<string, number>>;
  played: number;                   // challenges started (demo limit)
  demoLimit: number | null;
  nextId: number;
}

export type MinuteAction =
  | { type: 'start' }
  | { type: 'toggle'; challenge: number }
  | { type: 'move'; challenge: number; dir: -1 | 1 }
  | { type: 'lineupDone' }
  | { type: 'editLineup' }
  | { type: 'addContestant'; name: string }
  | { type: 'removeContestant'; id: string }
  | { type: 'go' }
  | { type: 'pause' }
  | { type: 'tick' }
  | { type: 'stop' }
  | { type: 'score'; id: string; points: number }
  | { type: 'next' }
  | { type: 'goto'; pos: number }
  /** Play this challenge next (the random-game spinner picks it). */
  | { type: 'random'; challenge: number }
  | { type: 'finish' }
  | { type: 'restart' }
  | { type: 'unlock' };

export function initMinute(opts: { demoLimit?: number | null } = {}): MinuteState {
  return {
    phase: 'intro', lineup: MINUTE_CHALLENGES.map((_, i) => i).slice(0, 6), pos: 0, step: 'lineup', runId: 0, timerSec: 60, left: 60, running: false,
    contestants: [], scores: {}, played: 0, demoLimit: opts.demoLimit ?? null, nextId: 1,
  };
}

export function current(st: MinuteState) { return MINUTE_CHALLENGES[st.lineup[st.pos]]; }

/** "Candy canes, a table" → ["Candy canes", "A table"] */
export function supplyList(s: string): string[] {
  return s.split(/,\s*/).map((x) => x.trim()).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1));
}

export function totals(st: MinuteState): (Contestant & { total: number })[] {
  return st.contestants
    .map((c) => ({ ...c, total: Object.values(st.scores).reduce((sum, row) => sum + (row[c.id] ?? 0), 0) }))
    .sort((a, b) => b.total - a.total);
}

export function minuteReducer(st: MinuteState, a: MinuteAction): MinuteState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', step: 'lineup' };

    case 'toggle': {
      if (a.challenge < 0 || a.challenge >= MINUTE_CHALLENGES.length) return st;
      const lineup = st.lineup.includes(a.challenge) ? st.lineup.filter((c) => c !== a.challenge) : [...st.lineup, a.challenge];
      return { ...st, lineup };
    }

    case 'move': {
      const i = st.lineup.indexOf(a.challenge), j = i + a.dir;
      if (i < 0 || j < 0 || j >= st.lineup.length) return st;
      const lineup = st.lineup.slice();
      [lineup[i], lineup[j]] = [lineup[j], lineup[i]];
      return { ...st, lineup };
    }

    case 'lineupDone':
      if (!st.lineup.length) return st;
      return { ...st, step: 'card', pos: Math.min(st.pos, st.lineup.length - 1), left: st.timerSec, running: false };

    case 'editLineup':
      return { ...st, step: 'lineup', running: false };

    case 'addContestant': {
      const name = a.name.replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!name || st.contestants.length >= MAX_TEAMS || st.contestants.some((c) => c.name.toLowerCase() === name.toLowerCase())) return st;
      return { ...st, contestants: [...st.contestants, { id: `c${st.nextId}`, name }], nextId: st.nextId + 1 };
    }

    case 'removeContestant':
      return { ...st, contestants: st.contestants.filter((c) => c.id !== a.id) };

    case 'go':
      if (st.step === 'card') {
        if (st.demoLimit !== null && st.played >= st.demoLimit) return { ...st, step: 'demo' };
        return { ...st, step: 'run', running: true, left: st.timerSec, runId: st.runId + 1, played: st.played + 1 };
      }
      if (st.step === 'run' && st.left > 0) return { ...st, running: true };
      return st;

    case 'pause':
      return st.step === 'run' ? { ...st, running: false } : st;

    case 'tick': {
      if (st.step !== 'run' || !st.running) return st;
      const left = Math.max(0, st.left - 1);
      return left === 0 ? { ...st, left: 0, running: false, step: 'score' } : { ...st, left };
    }

    case 'stop':
      return st.step === 'run' ? { ...st, running: false, step: 'score' } : st;

    case 'score': {
      if (!st.contestants.some((c) => c.id === a.id)) return st;
      const ch = st.lineup[st.pos];
      const pts = Math.max(0, Math.min(999, Math.round(a.points) || 0));
      return { ...st, scores: { ...st.scores, [ch]: { ...st.scores[ch], [a.id]: pts } } };
    }

    case 'next': {
      if (st.step !== 'score') return st;
      if (st.pos + 1 >= st.lineup.length) return { ...st, phase: 'end' };
      return { ...st, pos: st.pos + 1, step: 'card', left: st.timerSec, running: false };
    }

    case 'random': {
      if (a.challenge < 0 || a.challenge >= MINUTE_CHALLENGES.length || st.step === 'run') return st;
      const pos = st.step === 'lineup' ? 0 : st.step === 'score' ? st.pos + 1 : st.pos;
      const lineup = st.lineup.filter((c, i) => c !== a.challenge || i < pos);
      if (lineup.slice(0, pos).includes(a.challenge)) return st; // already played
      lineup.splice(pos, 0, a.challenge);
      if (st.step === 'demo') return { ...st, lineup };
      return { ...st, lineup, pos, step: 'card', left: st.timerSec, running: false };
    }

    case 'goto':
      if (a.pos < 0 || a.pos >= st.lineup.length) return st;
      return { ...st, pos: a.pos, step: 'card', left: st.timerSec, running: false };

    case 'finish':
      return { ...st, phase: 'end', running: false };

    case 'restart':
      return { ...initMinute({ demoLimit: st.demoLimit }), phase: 'play', lineup: st.lineup, contestants: st.contestants, nextId: st.nextId, played: st.played, step: 'card' };

    case 'unlock':
      return st.step === 'demo' ? { ...st, demoLimit: null, step: 'card' } : { ...st, demoLimit: null };
  }
}
