// Trivia LIVE: multiple-choice game show. Pure logic shared by host and phones.
import { TRIVIA, type TriviaQuestion } from '../content';
import { hashString, mulberry32, shuffle } from '../rng';

export const ROUND_SIZE = 20;
export const LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface TPlayer { id: string; name: string; avatar: string }
export interface Team { name: string; score: number }
export interface TAnswer { choice: number; ms: number }

export interface TriviaState {
  phase: 'intro' | 'play' | 'end';
  seed: number;
  /** Question index into the deck: the family's own questions first, then ours. */
  q: number;
  custom: TriviaQuestion[];
  onlyMine: boolean;
  step: 'ask' | 'reveal' | 'break' | 'demo';
  askId: number;
  askedAt: number;           // ms timestamp the question went up (from the action, so tests are pure)
  timerSec: number;          // 0 = no timer
  asked: number;             // questions asked this game (demo limit)
  demoLimit: number | null;
  players: TPlayer[];
  answers: Record<string, TAnswer>;        // this question only
  scores: Record<string, number>;          // phone players
  lastPoints: Record<string, number>;      // points earned on the last reveal
  teams: Team[];                           // solo mode
}

export type TriviaAction =
  | { type: 'start'; at: number }
  | { type: 'answer'; playerId: string; choice: number; at: number }
  | { type: 'reveal' }
  | { type: 'next'; at: number }
  | { type: 'round'; round: number; at: number }
  | { type: 'timerSec'; sec: number }
  | { type: 'teamScore'; team: number; delta: number }
  | { type: 'teams'; count: number }
  | { type: 'teamName'; team: number; name: string }
  | { type: 'finish' }
  | { type: 'restart'; seed: number; custom?: TriviaQuestion[]; onlyMine?: boolean }
  | { type: 'unlock' }
  | { type: 'players'; players: TPlayer[] };

const TEAM_NAMES = ['Team Tinsel', 'Team Jingle', 'Team Sprout', 'Team Frost'];

export function initTrivia(opts: { seed: number; demoLimit?: number | null; custom?: TriviaQuestion[]; onlyMine?: boolean }): TriviaState {
  const custom = opts.custom ?? [];
  return {
    phase: 'intro', seed: opts.seed, q: 0, custom, onlyMine: Boolean(opts.onlyMine) && custom.length > 0, step: 'ask', askId: 0, askedAt: 0, timerSec: 20, asked: 0,
    demoLimit: opts.demoLimit ?? null, players: [], answers: {}, scores: {}, lastPoints: {},
    teams: TEAM_NAMES.slice(0, 2).map((name) => ({ name, score: 0 })),
  };
}

export interface TRound { name: string; start: number; size: number }

/** The deck's rounds: a "Family round" of the host's own questions, then ours in rounds of 20. */
export function roundsOf(st: Pick<TriviaState, 'custom' | 'onlyMine'>): TRound[] {
  const c = st.custom.length;
  const rounds: TRound[] = c ? [{ name: 'Family round', start: 0, size: c }] : [];
  if (!st.onlyMine) {
    for (let s = 0, n = 1; s < TRIVIA.length; s += ROUND_SIZE, n++) rounds.push({ name: `Round ${n}`, start: c + s, size: Math.min(ROUND_SIZE, TRIVIA.length - s) });
  }
  return rounds;
}

export function totalQuestions(st: Pick<TriviaState, 'custom' | 'onlyMine'>): number {
  return st.custom.length + (st.onlyMine ? 0 : TRIVIA.length);
}

export function questionAt(st: Pick<TriviaState, 'custom'>, q: number): TriviaQuestion {
  return q < st.custom.length ? st.custom[q] : TRIVIA[q - st.custom.length];
}

/** Which round a question is in (index into roundsOf). */
export function roundOf(st: Pick<TriviaState, 'custom' | 'onlyMine'>, q: number): number {
  const rounds = roundsOf(st);
  let r = 0;
  rounds.forEach((x, i) => { if (q >= x.start) r = i; });
  return r;
}

/** The four choices for a question, shuffled per game so the answer isn't always in the same place. */
export function choicesFor(seed: number, q: number, t: TriviaQuestion): { choices: string[]; correct: number } {
  const all = shuffle([t.a, ...t.wrong], mulberry32(hashString(`trivia/${seed}/${q}`)));
  return { choices: all, correct: all.indexOf(t.a) };
}

/** Faster correct answers score more: 1000 at once, down to 500 at the buzzer. */
export function pointsFor(ms: number, timerSec: number): number {
  const limit = (timerSec || 20) * 1000;
  return Math.round(1000 - 500 * Math.min(1, Math.max(0, ms) / limit));
}

function ask(st: TriviaState, q: number, at: number): TriviaState {
  if (st.demoLimit !== null && st.asked >= st.demoLimit) return { ...st, step: 'demo' };
  return { ...st, phase: 'play', q, step: 'ask', askId: st.askId + 1, askedAt: at, asked: st.asked + 1, answers: {}, lastPoints: {} };
}

export function triviaReducer(st: TriviaState, a: TriviaAction): TriviaState {
  switch (a.type) {
    case 'start':
      return ask({ ...st, phase: 'play' }, st.q, a.at);

    case 'answer': {
      if (st.step !== 'ask' || st.answers[a.playerId]) return st;
      if (!st.players.some((p) => p.id === a.playerId)) return st;
      if (!Number.isInteger(a.choice) || a.choice < 0 || a.choice > 3) return st;
      return { ...st, answers: { ...st.answers, [a.playerId]: { choice: a.choice, ms: a.at - st.askedAt } } };
    }

    case 'reveal': {
      if (st.step !== 'ask') return st;
      const { correct } = choicesFor(st.seed, st.q, questionAt(st, st.q));
      const lastPoints: Record<string, number> = {};
      const scores = { ...st.scores };
      for (const [id, ans] of Object.entries(st.answers)) {
        const pts = ans.choice === correct ? pointsFor(ans.ms, st.timerSec) : 0;
        lastPoints[id] = pts;
        scores[id] = (scores[id] ?? 0) + pts;
      }
      return { ...st, step: 'reveal', scores, lastPoints };
    }

    case 'next': {
      if (st.step === 'ask') return st;
      if (st.step === 'demo') return st;
      const nq = st.q + 1;
      if (nq >= totalQuestions(st)) return { ...st, phase: 'end' };
      // Leaderboard between rounds.
      if (st.step === 'reveal' && roundsOf(st).some((r) => r.start === nq)) return { ...st, step: 'break' };
      return ask(st, nq, a.at);
    }

    case 'round': {
      const round = roundsOf(st)[a.round];
      return round ? ask(st, round.start, a.at) : st;
    }

    case 'timerSec':
      return { ...st, timerSec: [0, 10, 20, 30].includes(a.sec) ? a.sec : st.timerSec };

    case 'teamScore':
      if (!st.teams[a.team]) return st;
      return { ...st, teams: st.teams.map((t, i) => (i === a.team ? { ...t, score: t.score + a.delta } : t)) };

    case 'teams': {
      const n = Math.max(2, Math.min(4, Math.floor(a.count)));
      const teams = Array.from({ length: n }, (_, i) => st.teams[i] ?? { name: TEAM_NAMES[i], score: 0 });
      return { ...st, teams };
    }

    case 'teamName': {
      const name = a.name.replace(/\s+/g, ' ').slice(0, 20);
      if (!st.teams[a.team]) return st;
      return { ...st, teams: st.teams.map((t, i) => (i === a.team ? { ...t, name } : t)) };
    }

    case 'finish':
      return { ...st, phase: 'end' };

    case 'restart':
      return {
        ...initTrivia({ seed: a.seed, demoLimit: st.demoLimit, custom: a.custom ?? st.custom, onlyMine: a.onlyMine ?? st.onlyMine }), timerSec: st.timerSec, players: st.players,
        asked: st.asked, teams: st.teams.map((t) => ({ ...t, score: 0 })),
      };

    case 'unlock':
      return { ...st, demoLimit: null, step: st.step === 'demo' ? 'reveal' : st.step };

    case 'players':
      return { ...st, players: a.players };
  }
}

/** Phone players by score, best first. */
export function leaderboard(st: TriviaState): (TPlayer & { score: number })[] {
  return st.players.map((p) => ({ ...p, score: st.scores[p.id] ?? 0 })).sort((x, y) => y.score - x.score);
}
