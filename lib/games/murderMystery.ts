// Murder at the North Pole: a host-authoritative murder mystery party.
// The TV runs this reducer; phones get their own dossier through privateView.
// Pure functions only: no React and no content import (the story arrives with the 'load' action).
import { mulberry32, shuffle } from '../rng';
import { ROUNDS, type Exhibit, type MysteryCharacter, type Round, type Story } from './mysteryStory';

export const MIN_PLAYERS = 6, MAX_CAST = 12;

export type MMStep = 'lobby' | 'cast' | 'intro' | 'round' | 'accuse' | 'reveal' | 'awards';

/** One guest. `character` null = watcher. `here` false = left the room after casting (keeps the dossier for a rejoin). */
export interface Suspect { id: string; name: string; avatar: string; character: string | null; here: boolean }

export interface MMState {
  phase: 'intro' | 'play' | 'end'; step: MMStep; round: 0 | Round;
  story: Story | null; players: Suspect[]; opened: Exhibit['id'][];
  votes: Record<string, { suspect: string; at: number }>;           // voter id -> character id
  awardVotes: { performance: Record<string, string>; dressed: Record<string, string> };  // voter -> player id
  timerEndsAt: number | null; seed: number;
}

export type MMAction =
  | { type: 'start' } | { type: 'load'; story: Story }
  | { type: 'players'; players: { id: string; name: string; avatar: string }[] }
  | { type: 'cast' } | { type: 'reshuffle'; seed: number } | { type: 'reassign'; character: string; to: string }
  | { type: 'next' }
  | { type: 'open'; exhibit: Exhibit['id'] } | { type: 'timer'; endsAt: number | null }
  | { type: 'vote'; voter: string; suspect: string; at: number } | { type: 'closeVoting' }
  | { type: 'awardVote'; voter: string; kind: 'performance' | 'dressed'; target: string }
  | { type: 'awards' } | { type: 'finish' } | { type: 'restart'; seed: number };

export interface MMView {
  step: MMStep; round: 0 | Round; title: string;
  cast: { player: string; name: string; character: string | null; charName?: string; role?: string; costume?: string; avatar: string }[];
  opened: Pick<Exhibit, 'id' | 'title' | 'text' | 'art'>[];
  voted: string[];
  suspects: { id: string; name: string; role: string; avatar: string }[];
  result: null | { tally: { character: string; votes: number }[]; caught: boolean; killer: string; killerPlayer: string; confession: string };
  winners: null | ReturnType<typeof awardWinners>;
  timerEndsAt: number | null;
}

export interface MMPrivate {
  character: MysteryCharacter | null;
  killer: boolean; myVote: string | null; myAwardVotes: { performance?: string; dressed?: string };
  caught: boolean | null;
}

/** The guilty character, read from the loaded story so no id ships in the client code. */
const killerOf = (st: MMState): string | null => st.story?.characters.find((c) => c.killer)?.id ?? null;
const PAST_REVEAL: MMStep[] = ['reveal', 'awards'];

export function initMystery(opts: { seed?: number } = {}): MMState {
  return {
    phase: 'intro', step: 'lobby', round: 0, story: null, players: [], opened: [],
    votes: {}, awardVotes: { performance: {}, dressed: {} }, timerEndsAt: null, seed: opts.seed ?? 1,
  };
}

/** Characters in deal order: core first, then optional, both in story order. */
function dealOrder(story: Story): string[] {
  return [...story.characters.filter((c) => c.core), ...story.characters.filter((c) => !c.core)].map((c) => c.id);
}

function deal(st: MMState, seed: number): MMState {
  if (!st.story) return st;
  const here = st.players.filter((p) => p.here);
  if (here.length < MIN_PLAYERS) return st;
  const order = shuffle(here.map((p) => p.id), mulberry32(seed));
  const chars = dealOrder(st.story).slice(0, MAX_CAST);
  const byPlayer = new Map(order.map((id, i) => [id, chars[i] ?? null]));
  return { ...st, seed, step: 'cast', players: here.map((p) => ({ ...p, character: byPlayer.get(p.id) ?? null })) };
}

function mergePlayers(st: MMState, roster: { id: string; name: string; avatar: string }[]): MMState {
  if (st.step === 'lobby') {
    return { ...st, players: roster.map((p) => ({ ...p, character: st.players.find((x) => x.id === p.id)?.character ?? null, here: true })) };
  }
  const players: Suspect[] = st.players.map((p) => {
    const r = roster.find((x) => x.id === p.id);
    return r ? { ...p, name: r.name, avatar: r.avatar, here: true } : { ...p, here: false };
  });
  const known = new Set(players.map((p) => p.id));
  for (const r of roster) {
    if (known.has(r.id)) continue;
    const taken = new Set(players.map((p) => p.character).filter(Boolean));
    const free = st.story && taken.size < MAX_CAST
      ? dealOrder(st.story).find((id) => !taken.has(id) && !st.story!.characters.find((c) => c.id === id)!.core) ?? null
      : null;
    players.push({ ...r, character: free, here: true });
  }
  return { ...st, players };
}

function nextStep(st: MMState): MMState {
  switch (st.step) {
    case 'cast': return { ...st, step: 'intro', round: 0, timerEndsAt: null };
    case 'intro': return { ...st, step: 'round', round: 1, timerEndsAt: null };
    case 'round':
      return st.round < 3
        ? { ...st, round: (st.round + 1) as Round, timerEndsAt: null }
        : { ...st, step: 'accuse', timerEndsAt: null };
    case 'accuse': return { ...st, step: 'reveal', timerEndsAt: null };
    case 'reveal': return { ...st, step: 'awards' };
    default: return st;
  }
}

export function murderMysteryReducer(st: MMState, a: MMAction): MMState {
  switch (a.type) {
    case 'start': return st.phase === 'intro' ? { ...st, phase: 'play' } : st;
    case 'load': return { ...st, story: a.story };
    case 'players': return mergePlayers(st, a.players);
    case 'cast': return st.step === 'lobby' ? deal(st, st.seed) : st;
    case 'reshuffle': return st.step === 'cast' ? deal(st, a.seed) : st;
    case 'reassign': {
      if (st.step === 'lobby' || !st.story?.characters.some((c) => c.id === a.character)) return st;
      if (!st.players.some((p) => p.id === a.to)) return st;
      return {
        ...st,
        players: st.players.map((p) =>
          p.id === a.to ? { ...p, character: a.character } : p.character === a.character ? { ...p, character: null } : p),
      };
    }
    case 'next': return nextStep(st);
    case 'open': {
      const ex = st.story?.exhibits.find((e) => e.id === a.exhibit);
      if (!ex || st.round === 0 || ex.round > st.round || st.opened.includes(a.exhibit)) return st;
      return { ...st, opened: [...st.opened, a.exhibit] };
    }
    case 'timer': return { ...st, timerEndsAt: a.endsAt };
    case 'vote': {
      if (st.step !== 'accuse') return st;
      if (!st.players.some((p) => p.id === a.voter)) return st;
      if (!st.players.some((p) => p.character === a.suspect)) return st;
      return { ...st, votes: { ...st.votes, [a.voter]: { suspect: a.suspect, at: a.at } } };
    }
    case 'closeVoting': return st.step === 'accuse' ? { ...st, step: 'reveal', timerEndsAt: null } : st;
    case 'awards': return st.step === 'reveal' ? { ...st, step: 'awards' } : st;
    case 'awardVote': {
      if (st.step !== 'awards' || a.voter === a.target) return st;
      const target = st.players.find((p) => p.id === a.target);
      if (!target || target.character === null || !st.players.some((p) => p.id === a.voter)) return st;
      return { ...st, awardVotes: { ...st.awardVotes, [a.kind]: { ...st.awardVotes[a.kind], [a.voter]: a.target } } };
    }
    case 'finish': return { ...st, phase: 'end' };
    case 'restart':
      return {
        ...initMystery({ seed: a.seed }), phase: 'play', story: st.story,
        players: st.players.filter((p) => p.here).map((p) => ({ ...p, character: null })),
      };
    default: return st;
  }
}

/** Votes per accused character, most first (ties keep story order). */
export function tally(st: MMState): { character: string; votes: number }[] {
  const n = new Map<string, number>();
  for (const v of Object.values(st.votes)) n.set(v.suspect, (n.get(v.suspect) ?? 0) + 1);
  const order = st.story ? st.story.characters.map((c) => c.id) : [];
  return [...n.entries()]
    .map(([character, votes]) => ({ character, votes }))
    .sort((a, b) => b.votes - a.votes || order.indexOf(a.character) - order.indexOf(b.character));
}

/** Caught only when the killer alone has the most votes. */
export function outcome(st: MMState): { caught: boolean; accused: string[] } {
  const t = tally(st);
  if (!t.length) return { caught: false, accused: [] };
  const accused = t.filter((x) => x.votes === t[0].votes).map((x) => x.character);
  return { caught: accused.length === 1 && accused[0] === killerOf(st), accused };
}

/** Core characters held by nobody who is still in the room. */
export function missingCore(st: MMState): string[] {
  if (!st.story || st.step === 'lobby') return [];
  return st.story.characters
    .filter((c) => c.core && !st.players.some((p) => p.here && p.character === c.id))
    .map((c) => c.id);
}

function topOf(votes: Record<string, string>): string[] {
  const n = new Map<string, number>();
  for (const t of Object.values(votes)) n.set(t, (n.get(t) ?? 0) + 1);
  const max = Math.max(0, ...n.values());
  return max ? [...n.entries()].filter(([, v]) => v === max).map(([k]) => k).sort() : [];
}

export function awardWinners(st: MMState): { detective: string[]; performance: string[]; dressed: string[] } {
  const killer = killerOf(st);
  const killerPlayer = st.players.find((p) => p.character === killer)?.id;
  const detective = Object.entries(st.votes)
    .filter(([voter, v]) => v.suspect === killer && voter !== killerPlayer)
    .sort((a, b) => a[1].at - b[1].at)
    .map(([voter]) => voter);
  return { detective, performance: topOf(st.awardVotes.performance), dressed: topOf(st.awardVotes.dressed) };
}

function charOf(st: MMState, id: string | null): MysteryCharacter | undefined {
  return id ? st.story?.characters.find((c) => c.id === id) : undefined;
}

export function publicView(st: MMState): MMView {
  const story = st.story;
  const castIds = new Set(st.players.map((p) => p.character).filter(Boolean));
  const revealed = PAST_REVEAL.includes(st.step);
  let result: MMView['result'] = null;
  if (revealed && story) {
    const o = outcome(st);
    result = {
      tally: tally(st), caught: o.caught, killer: killerOf(st) ?? '',
      killerPlayer: st.players.find((p) => p.character === killerOf(st))?.id ?? '',
      confession: o.caught ? story.solution.confession : story.solution.gotAway,
    };
  }
  return {
    step: st.step, round: st.round, title: story?.title ?? '',
    cast: st.players.filter((p) => p.here).map((p) => {
      const c = charOf(st, p.character);
      return c
        ? { player: p.id, name: p.name, character: c.id, charName: c.name, role: c.role, costume: c.costume, avatar: c.avatar }
        : { player: p.id, name: p.name, character: null, avatar: p.avatar };
    }),
    opened: (story?.exhibits ?? []).filter((e) => st.opened.includes(e.id)).map(({ id, title, text, art }) => ({ id, title, text, art })),
    voted: Object.keys(st.votes),
    suspects: (story?.characters ?? []).filter((c) => castIds.has(c.id)).map(({ id, name, role, avatar }) => ({ id, name, role, avatar })),
    result,
    winners: st.step === 'awards' ? awardWinners(st) : null,
    timerEndsAt: st.timerEndsAt,
  };
}

export function privateView(st: MMState, playerId: string): MMPrivate | null {
  const p = st.players.find((x) => x.id === playerId);
  if (!p) return null;
  const c = charOf(st, p.character);
  const killer = !!c?.killer;
  const character: MysteryCharacter | null = c
    ? { ...c, clues: Object.fromEntries(ROUNDS.map((r) => [r, r <= st.round ? c.clues[r] : []])) as Record<Round, string[]> }
    : null;
  const av = st.awardVotes;
  return {
    character, killer,
    myVote: st.votes[playerId]?.suspect ?? null,
    myAwardVotes: {
      ...(av.performance[playerId] ? { performance: av.performance[playerId] } : {}),
      ...(av.dressed[playerId] ? { dressed: av.dressed[playerId] } : {}),
    },
    caught: killer && PAST_REVEAL.includes(st.step) ? outcome(st).caught : null,
  };
}
