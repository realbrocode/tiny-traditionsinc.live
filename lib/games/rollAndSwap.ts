// Roll & Swap: pure game logic shared by the host screen and phones.
import { ROLL_AND_SWAP, type RollRound, type WildCard } from '../content';

export interface Player { id: string; name: string; avatar: string }

export interface RSSettings {
  timerSec: number;               // Round 2 timer
  rounds: [boolean, boolean, boolean];
  wildCards: boolean;
  kidsMode: boolean;              // no steals
  giftTracker: boolean;
}

export type RSCard =
  | { kind: 'round'; round: number }
  | { kind: 'rule'; round: number; face: number; text: string; by?: string }
  | { kind: 'wild'; round: number; face: number; card: WildCard; by?: string }
  | { kind: 'timeup' }
  | { kind: 'demo' };

export interface Gift { id: number; holder: string | null } // null = still in the pile

export interface RSState {
  phase: 'intro' | 'play' | 'end';
  round: number;                  // 0..2
  settings: RSSettings;
  card: RSCard | null;
  hits: number[][];               // faces rolled per round (for the rule list highlight)
  face: number | null;            // last face rolled
  rollId: number;                 // increments on every roll (drives animations)
  rolls: number;                  // total rolls this game (demo limit)
  demoLimit: number | null;       // null = unlocked
  timerLeft: number;
  timerRunning: boolean;
  usedWild: number[];
  players: Player[];
  turn: number;                   // index into players
  gifts: Gift[];
  lastMove: { giftId: number; from: string | null; to: string | null; id: number } | null;
}

export type RSAction =
  | { type: 'start' }
  | { type: 'setRound'; round: number }
  | { type: 'roll'; face: number; wildPick: number; by?: string }
  | { type: 'timer'; op: 'start' | 'pause' | 'reset' }
  | { type: 'tick' }
  | { type: 'finish' }
  | { type: 'restart' }
  | { type: 'settings'; patch: Partial<RSSettings> }
  | { type: 'unlock' }
  | { type: 'players'; players: Player[] }
  | { type: 'nextTurn' }
  | { type: 'moveGift'; giftId: number; to: string | null }
  | { type: 'setGiftCount'; count: number };

export const DEFAULT_SETTINGS: RSSettings = {
  timerSec: 180, rounds: [true, true, true], wildCards: true, kidsMode: false, giftTracker: true,
};

export const RS_ROUNDS: RollRound[] = ROLL_AND_SWAP.rounds;
export const RS_WILD: WildCard[] = ROLL_AND_SWAP.wild_cards;

/** Kids mode swaps every "steal" for something gentler. */
const KIDS: Record<string, string> = {
  'Steal one gift from anyone.': 'Swap one gift with anyone who says yes.',
  'Steal one gift. No mercy.': 'Give everyone a high five. Keep your gifts.',
  'Sing one line of any carol, then steal a gift.': 'Sing one line of any carol, then swap a gift with anyone.',
};
export function kidsSafe(text: string, kids: boolean): string {
  return kids ? KIDS[text] ?? text : text;
}

export function ruleText(round: number, face: number, s: RSSettings): string {
  const raw = RS_ROUNDS[round].rules[face - 1];
  if (round === 1 && face === 6 && !s.wildCards) return 'Lucky six! Everyone passes every gift right.';
  return kidsSafe(raw, s.kidsMode);
}

export function wildCard(i: number, s: RSSettings): WildCard {
  const c = RS_WILD[i];
  return { title: c.title, text: kidsSafe(c.text, s.kidsMode) };
}

export function initRS(opts: { demoLimit?: number | null; settings?: Partial<RSSettings> } = {}): RSState {
  const settings = { ...DEFAULT_SETTINGS, ...opts.settings };
  return {
    phase: 'intro', round: firstRound(settings), settings, card: null, hits: [[], [], []], face: null,
    rollId: 0, rolls: 0, demoLimit: opts.demoLimit ?? null, timerLeft: settings.timerSec, timerRunning: false,
    usedWild: [], players: [], turn: 0, gifts: [], lastMove: null,
  };
}

function firstRound(s: RSSettings): number {
  const i = s.rounds.findIndex(Boolean);
  return i < 0 ? 0 : i;
}

export function nextRound(s: RSSettings, from: number): number | null {
  for (let r = from + 1; r < 3; r++) if (s.rounds[r]) return r;
  return null;
}

export function demoLeft(st: RSState): number | null {
  return st.demoLimit === null ? null : Math.max(0, st.demoLimit - st.rolls);
}

export function currentPlayer(st: RSState): Player | null {
  return st.players.length ? st.players[st.turn % st.players.length] : null;
}

/** Pick a wild card index that hasn't come up yet (wraps when all 8 are used). */
export function pickWild(used: number[], rand: () => number): number {
  const free = RS_WILD.map((_, i) => i).filter((i) => !used.includes(i));
  const pool = free.length ? free : RS_WILD.map((_, i) => i);
  return pool[Math.floor(rand() * pool.length)];
}

export function rsReducer(st: RSState, a: RSAction): RSState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', round: firstRound(st.settings), card: { kind: 'round', round: firstRound(st.settings) }, timerLeft: st.settings.timerSec, timerRunning: false };

    case 'setRound':
      if (a.round < 0 || a.round > 2) return st;
      return { ...st, phase: 'play', round: a.round, card: { kind: 'round', round: a.round }, timerLeft: st.settings.timerSec, timerRunning: false };

    case 'roll': {
      if (st.phase !== 'play') return st;
      if (a.face < 1 || a.face > 6) return st;
      if (st.demoLimit !== null && st.rolls >= st.demoLimit) return { ...st, card: { kind: 'demo' } };
      const hits = st.hits.map((h, i) => (i === st.round ? [...h, a.face] : h));
      const base = { ...st, hits, face: a.face, rollId: st.rollId + 1, rolls: st.rolls + 1 };
      let card: RSCard;
      let usedWild = st.usedWild;
      if (st.round === 1 && a.face === 6 && st.settings.wildCards) {
        card = { kind: 'wild', round: st.round, face: 6, card: wildCard(a.wildPick, st.settings), by: a.by };
        usedWild = [...st.usedWild, a.wildPick];
      } else {
        card = { kind: 'rule', round: st.round, face: a.face, text: ruleText(st.round, a.face, st.settings), by: a.by };
      }
      // Round 1, six: "roll again", so the turn stays with the same player.
      const keepTurn = st.round === 0 && a.face === 6;
      const turn = st.players.length && !keepTurn ? (st.turn + 1) % st.players.length : st.turn;
      return { ...base, card, usedWild, turn };
    }

    case 'timer':
      if (a.op === 'start') return { ...st, timerRunning: st.timerLeft > 0 };
      if (a.op === 'pause') return { ...st, timerRunning: false };
      return { ...st, timerRunning: false, timerLeft: st.settings.timerSec };

    case 'tick': {
      if (!st.timerRunning) return st;
      const left = Math.max(0, st.timerLeft - 1);
      if (left === 0) return { ...st, timerLeft: 0, timerRunning: false, card: { kind: 'timeup' } };
      return { ...st, timerLeft: left };
    }

    case 'finish':
      return { ...st, phase: 'end', timerRunning: false };

    case 'restart':
      return { ...initRS({ demoLimit: st.demoLimit, settings: st.settings }), rolls: st.rolls, players: st.players, gifts: st.gifts.map((g) => ({ ...g, holder: null })), phase: 'play', card: { kind: 'round', round: firstRound(st.settings) } };

    case 'settings': {
      const settings = { ...st.settings, ...a.patch };
      const timerLeft = a.patch.timerSec !== undefined && !st.timerRunning ? settings.timerSec : st.timerLeft;
      return { ...st, settings, timerLeft };
    }

    case 'unlock':
      return { ...st, demoLimit: null, card: st.card?.kind === 'demo' ? { kind: 'round', round: st.round } : st.card };

    case 'players': {
      const cur = currentPlayer(st);
      const players = a.players;
      let turn = cur ? players.findIndex((p) => p.id === cur.id) : 0;
      if (turn < 0) turn = players.length ? st.turn % players.length : 0;
      let gifts = st.gifts;
      if (gifts.length < players.length) {
        gifts = [...gifts, ...Array.from({ length: players.length - gifts.length }, (_, i) => ({ id: gifts.length + i + 1, holder: null }))];
      }
      return { ...st, players, turn, gifts };
    }

    case 'nextTurn':
      return st.players.length ? { ...st, turn: (st.turn + 1) % st.players.length } : st;

    case 'moveGift': {
      const g = st.gifts.find((x) => x.id === a.giftId);
      if (!g || g.holder === a.to) return st;
      if (a.to !== null && !st.players.some((p) => p.id === a.to)) return st;
      return {
        ...st,
        gifts: st.gifts.map((x) => (x.id === a.giftId ? { ...x, holder: a.to } : x)),
        lastMove: { giftId: a.giftId, from: g.holder, to: a.to, id: (st.lastMove?.id ?? 0) + 1 },
      };
    }

    case 'setGiftCount': {
      const n = Math.max(0, Math.min(40, Math.floor(a.count)));
      const gifts = n <= st.gifts.length ? st.gifts.slice(0, n) : [...st.gifts, ...Array.from({ length: n - st.gifts.length }, (_, i) => ({ id: st.gifts.length + i + 1, holder: null }))];
      return { ...st, gifts };
    }
  }
}

/** Dice face → cube rotation (degrees) so that face points at the viewer. */
export const FACE_ROT: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
