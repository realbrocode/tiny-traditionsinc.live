// Christmas Charades: teams take timed turns acting out prompts. Easy 1, Medium 2, Tricky 3 points.
import { CHARADES } from '../content';
import { mulberry32, shuffle } from '../rng';

export const LEVELS = ['Easy', 'Medium', 'Tricky'] as const;
export type Level = (typeof LEVELS)[number];
export const POINTS: Record<Level, number> = { Easy: 1, Medium: 2, Tricky: 3 };

export interface CPlayer { id: string; name: string; avatar: string }
export interface CTeam { name: string; score: number }

export interface CharadesState {
  phase: 'intro' | 'play' | 'end';
  seed: number;
  teams: CTeam[];
  team: number;                          // whose turn
  level: Level;
  decks: Record<Level, number[]>;        // shuffled prompt indices per level
  next: Record<Level, number>;           // position in each deck
  prompt: number | null;                 // index into CHARADES[level]
  step: 'pick' | 'act' | 'result' | 'demo';
  turnId: number;
  startedAt: number;
  timerSec: number;
  got: string[];                         // prompts guessed this turn
  skipped: string[];
  shown: number;                         // prompts shown this game (demo limit)
  demoLimit: number | null;
  players: CPlayer[];
  actor: number;                         // rotates through phone players
}

export type CharadesAction =
  | { type: 'start' }
  | { type: 'go'; level: Level; at: number }
  | { type: 'got' }
  | { type: 'skip' }
  | { type: 'timeUp' }
  | { type: 'nextTeam' }
  | { type: 'teamName'; team: number; name: string }
  | { type: 'teams'; count: number }
  | { type: 'adjust'; team: number; delta: number }
  | { type: 'timerSec'; sec: number }
  | { type: 'finish' }
  | { type: 'restart'; seed: number }
  | { type: 'unlock' }
  | { type: 'players'; players: CPlayer[] };

const TEAM_NAMES = ['Team Tinsel', 'Team Jingle', 'Team Sprout', 'Team Frost'];

export function initCharades(opts: { seed: number; demoLimit?: number | null }): CharadesState {
  const decks = Object.fromEntries(LEVELS.map((l, i) => [l, shuffle(CHARADES[l].map((_, k) => k), mulberry32(opts.seed + i * 7919))])) as Record<Level, number[]>;
  return {
    phase: 'intro', seed: opts.seed, teams: TEAM_NAMES.slice(0, 2).map((name) => ({ name, score: 0 })), team: 0, level: 'Easy',
    decks, next: { Easy: 0, Medium: 0, Tricky: 0 }, prompt: null, step: 'pick', turnId: 0, startedAt: 0, timerSec: 60,
    got: [], skipped: [], shown: 0, demoLimit: opts.demoLimit ?? null, players: [], actor: 0,
  };
}

export function promptText(st: CharadesState): string | null {
  return st.prompt === null ? null : CHARADES[st.level][st.prompt];
}

/** The phone player acting this turn (null in solo play). */
export function actorOf(st: CharadesState): CPlayer | null {
  return st.players.length ? st.players[st.actor % st.players.length] : null;
}

/** Draw the next card from the level's deck (wrapping when it runs out). */
function draw(st: CharadesState): CharadesState {
  if (st.demoLimit !== null && st.shown >= st.demoLimit) return { ...st, prompt: null, step: 'demo' };
  const deck = st.decks[st.level];
  const pos = st.next[st.level] % deck.length;
  return { ...st, prompt: deck[pos], next: { ...st.next, [st.level]: pos + 1 }, shown: st.shown + 1 };
}

export function charadesReducer(st: CharadesState, a: CharadesAction): CharadesState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', step: 'pick' };

    case 'go':
      if (st.step !== 'pick' || !LEVELS.includes(a.level)) return st;
      return draw({ ...st, phase: 'play', level: a.level, step: 'act', turnId: st.turnId + 1, startedAt: a.at, got: [], skipped: [] });

    case 'got': {
      if (st.step !== 'act' || st.prompt === null) return st;
      const text = CHARADES[st.level][st.prompt];
      const teams = st.teams.map((t, i) => (i === st.team ? { ...t, score: t.score + POINTS[st.level] } : t));
      return draw({ ...st, teams, got: [...st.got, text] });
    }

    case 'skip':
      if (st.step !== 'act' || st.prompt === null) return st;
      return draw({ ...st, skipped: [...st.skipped, CHARADES[st.level][st.prompt]] });

    case 'timeUp':
      if (st.step !== 'act') return st;
      return { ...st, step: 'result', prompt: null };

    case 'nextTeam':
      if (st.step === 'act' || st.step === 'demo') return st;
      return { ...st, step: 'pick', team: (st.team + 1) % st.teams.length, actor: st.players.length ? (st.actor + 1) % st.players.length : 0, got: [], skipped: [] };

    case 'teamName': {
      if (!st.teams[a.team]) return st;
      const name = a.name.replace(/\s+/g, ' ').slice(0, 20);
      return { ...st, teams: st.teams.map((t, i) => (i === a.team ? { ...t, name } : t)) };
    }

    case 'teams': {
      const n = Math.max(2, Math.min(4, Math.floor(a.count)));
      return { ...st, teams: Array.from({ length: n }, (_, i) => st.teams[i] ?? { name: TEAM_NAMES[i], score: 0 }), team: st.team % n };
    }

    case 'adjust':
      if (!st.teams[a.team]) return st;
      return { ...st, teams: st.teams.map((t, i) => (i === a.team ? { ...t, score: t.score + a.delta } : t)) };

    case 'timerSec':
      return { ...st, timerSec: [30, 60, 90, 120].includes(a.sec) ? a.sec : st.timerSec };

    case 'finish':
      return { ...st, phase: 'end', step: st.step === 'act' ? 'result' : st.step };

    case 'restart':
      return { ...initCharades({ seed: a.seed, demoLimit: st.demoLimit }), phase: 'play', shown: st.shown, timerSec: st.timerSec, players: st.players, teams: st.teams.map((t) => ({ ...t, score: 0 })) };

    case 'unlock':
      return st.step === 'demo' ? { ...st, demoLimit: null, step: 'result' } : { ...st, demoLimit: null };

    case 'players':
      return { ...st, players: a.players, actor: a.players.length ? st.actor % a.players.length : 0 };
  }
}
