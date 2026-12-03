// Secret Mission: every guest is an agent with a private mission on their phone.
// The TV runs this reducer (host-authoritative); phones send intents (done, skip, accuse, verdict).
import { MISSIONS, MISSION_SCORING, type Mission, type MissionType } from '../content';
import { mulberry32, shuffle } from '../rng';

export const MISSION_TYPES: MissionType[] = ['Say it', 'Do it', 'Sneaky'];
export const KIDS_TYPES: MissionType[] = ['Say it', 'Do it'];
export const MAX_SKIPS = 2;

export const CODENAMES = [
  'Gingersnap', 'Tinsel', 'Snowdrop', 'Jingle', 'Sprout', 'Cocoa', 'Mistletoe', 'Peppermint', 'Sugarplum', 'Frost',
  'Holly', 'Pinecone', 'Marshmallow', 'Sleighbell', 'Cranberry', 'Biscuit', 'Twinkle', 'Snowball', 'Cinnamon', 'Fig',
  'Velvet', 'Ribbon', 'Icicle', 'Toffee', 'Sparkle', 'Clove', 'Mittens', 'Chestnut', 'Bauble', 'Candlewick',
];

export interface Agent {
  id: string; name: string; avatar: string; codename: string;
  score: number;
  mission: number | null;   // mission n
  skips: number;
  done: number;              // missions completed
  caught: number;            // times this agent was busted
  catches: number;           // correct accusations
  misses: number;            // wrong accusations
}

/** One mission dealt to one agent, and what became of it (mirrors the `assignments` table). */
export interface Deal { agent: string; n: number; status: 'active' | 'done' | 'skipped' | 'caught'; by?: string }

export interface Accusation { id: number; by: string; target: string; guess: string }

/** The latest thing that happened, for TV toasts and phone banners. */
export interface SMEvent { id: number; kind: 'done' | 'busted' | 'miss'; agent: string; other?: string }

export interface SMState {
  phase: 'intro' | 'play' | 'end';
  step: 'lobby' | 'live' | 'debrief' | 'demo';
  types: MissionType[];
  agents: Agent[];
  deals: Deal[];
  accusations: Accusation[];
  event: SMEvent | null;
  seed: number;
  nextId: number;
  completed: number;
  reveal: number;            // debrief: how many completed missions are showing
  demoLimit: number | null;
}

export type SMAction =
  | { type: 'start' }
  | { type: 'players'; players: { id: string; name: string; avatar: string }[] }
  | { type: 'types'; types: MissionType[] }
  | { type: 'begin' }
  | { type: 'done'; agent: string }
  | { type: 'skip'; agent: string }
  | { type: 'accuse'; by: string; target: string; guess: string }
  | { type: 'cancelAccuse'; by: string }
  | { type: 'verdict'; agent: string; accusation: number; right: boolean }
  | { type: 'debrief' }
  | { type: 'revealNext' }
  | { type: 'finish' }
  | { type: 'restart'; seed: number }
  | { type: 'unlock' };

export function initSecretMission(opts: { seed?: number; demoLimit?: number | null } = {}): SMState {
  return {
    phase: 'intro', step: 'lobby', types: [...MISSION_TYPES], agents: [], deals: [], accusations: [], event: null,
    seed: opts.seed ?? 1, nextId: 1, completed: 0, reveal: 0, demoLimit: opts.demoLimit ?? null,
  };
}

export const missionByN = (n: number | null | undefined): Mission | undefined => (n == null ? undefined : MISSIONS.find((m) => m.n === n));

/** Next unused mission of an allowed type. Starts over (minus missions in hand) when the pile runs out. */
function deal(st: SMState, agentId: string): SMState {
  const inHand = new Set(st.agents.map((a) => a.mission).filter((n): n is number => n !== null));
  const pool = MISSIONS.filter((m) => st.types.includes(m.type));
  const used = new Set(st.deals.map((d) => d.n));
  let options = pool.filter((m) => !used.has(m.n) && !inHand.has(m.n));
  if (!options.length) options = pool.filter((m) => !inHand.has(m.n));
  if (!options.length) options = pool;
  const rand = mulberry32((st.seed ^ Math.imul(st.nextId, 0x9e3779b1)) >>> 0);
  const pick = options[Math.floor(rand() * options.length)];
  return {
    ...st,
    nextId: st.nextId + 1,
    agents: st.agents.map((a) => (a.id === agentId ? { ...a, mission: pick.n } : a)),
    deals: [...st.deals, { agent: agentId, n: pick.n, status: 'active' }],
  };
}

/** Close the agent's active deal with a status. */
function close(st: SMState, agentId: string, status: Deal['status'], by?: string): SMState {
  const a = st.agents.find((x) => x.id === agentId);
  if (!a || a.mission === null) return st;
  let idx = -1;
  st.deals.forEach((d, i) => { if (d.agent === agentId && d.status === 'active') idx = i; });
  const deals = st.deals.slice();
  if (idx >= 0) deals[idx] = { ...deals[idx], status, ...(by ? { by } : {}) };
  return { ...st, deals, agents: st.agents.map((x) => (x.id === agentId ? { ...x, mission: null } : x)) };
}

function patch(st: SMState, id: string, f: (a: Agent) => Partial<Agent>): SMState {
  return { ...st, agents: st.agents.map((a) => (a.id === id ? { ...a, ...f(a) } : a)) };
}

/** Drop accusations that involve an agent whose mission just changed. */
function dropAccusations(st: SMState, agentId: string): SMState {
  return { ...st, accusations: st.accusations.filter((x) => x.target !== agentId) };
}

function codenameFor(st: SMState): string {
  const taken = new Set(st.agents.map((a) => a.codename));
  const order = shuffle(CODENAMES, mulberry32(st.seed));
  const free = order.find((c) => !taken.has(`Agent ${c}`));
  return `Agent ${free ?? `X-${st.agents.length + 1}`}`;
}

export function secretMissionReducer(st: SMState, a: SMAction): SMState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', step: st.step === 'debrief' ? 'lobby' : st.step };

    case 'players': {
      const ids = new Set(a.players.map((p) => p.id));
      let next: SMState = {
        ...st,
        agents: st.agents.filter((x) => ids.has(x.id)).map((x) => {
          const p = a.players.find((q) => q.id === x.id)!;
          return p.name === x.name && p.avatar === x.avatar ? x : { ...x, name: p.name, avatar: p.avatar };
        }),
        accusations: st.accusations.filter((x) => ids.has(x.by) && ids.has(x.target)),
      };
      for (const p of a.players) {
        if (next.agents.some((x) => x.id === p.id)) continue;
        const agent: Agent = { id: p.id, name: p.name, avatar: p.avatar, codename: codenameFor(next), score: 0, mission: null, skips: 0, done: 0, caught: 0, catches: 0, misses: 0 };
        next = { ...next, agents: [...next.agents, agent] };
        if (next.step === 'live') next = deal(next, p.id);
      }
      if (next.agents.length === st.agents.length && next.agents.every((x, i) => x === st.agents[i]) && next.accusations.length === st.accusations.length) return st;
      return next;
    }

    case 'types': {
      const types = MISSION_TYPES.filter((t) => a.types.includes(t));
      return types.length ? { ...st, types } : st;
    }

    case 'begin': {
      if (st.step !== 'lobby' || st.agents.length === 0) return st;
      let next: SMState = { ...st, step: 'live' };
      for (const x of st.agents) if (x.mission === null) next = deal(next, x.id);
      return next;
    }

    case 'done': {
      const ag = st.agents.find((x) => x.id === a.agent);
      if (st.step !== 'live' || !ag || ag.mission === null) return st;
      let next = close(st, ag.id, 'done');
      next = patch(next, ag.id, (x) => ({ score: x.score + MISSION_SCORING.complete, done: x.done + 1 }));
      next = { ...dropAccusations(next, ag.id), completed: st.completed + 1, event: { id: st.nextId, kind: 'done', agent: ag.id } };
      next = deal({ ...next, nextId: next.nextId + 1 }, ag.id);
      if (next.demoLimit !== null && next.completed >= next.demoLimit) next = { ...next, step: 'demo', accusations: [] };
      return next;
    }

    case 'skip': {
      const ag = st.agents.find((x) => x.id === a.agent);
      if (st.step !== 'live' || !ag || ag.mission === null || ag.skips >= MAX_SKIPS) return st;
      let next = close(st, ag.id, 'skipped');
      next = patch(dropAccusations(next, ag.id), ag.id, (x) => ({ skips: x.skips + 1 }));
      return deal(next, ag.id);
    }

    case 'accuse': {
      const by = st.agents.find((x) => x.id === a.by), target = st.agents.find((x) => x.id === a.target);
      const guess = String(a.guess ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (st.step !== 'live' || !by || !target || by.id === target.id || target.mission === null || !guess) return st;
      if (st.accusations.some((x) => x.by === by.id || x.target === target.id)) return st;
      return { ...st, nextId: st.nextId + 1, accusations: [...st.accusations, { id: st.nextId, by: by.id, target: target.id, guess }] };
    }

    case 'cancelAccuse':
      return st.accusations.some((x) => x.by === a.by) ? { ...st, accusations: st.accusations.filter((x) => x.by !== a.by) } : st;

    case 'verdict': {
      const acc = st.accusations.find((x) => x.id === a.accusation && x.target === a.agent);
      if (st.step !== 'live' || !acc) return st;
      let next: SMState = { ...st, accusations: st.accusations.filter((x) => x.id !== acc.id) };
      if (a.right) {
        next = patch(next, acc.by, (x) => ({ score: x.score + MISSION_SCORING.catch, catches: x.catches + 1 }));
        next = patch(next, acc.target, (x) => ({ caught: x.caught + 1 }));
        next = close(next, acc.target, 'caught', acc.by);
        next = { ...next, event: { id: next.nextId, kind: 'busted', agent: acc.target, other: acc.by }, nextId: next.nextId + 1 };
        next = deal(next, acc.target);
      } else {
        next = patch(next, acc.by, (x) => ({ score: x.score + MISSION_SCORING.wrong_accusation, misses: x.misses + 1 }));
        next = { ...next, event: { id: next.nextId, kind: 'miss', agent: acc.target, other: acc.by }, nextId: next.nextId + 1 };
      }
      return next;
    }

    case 'debrief':
      return st.step === 'lobby' ? st : { ...st, step: 'debrief', accusations: [], reveal: 0 };

    case 'revealNext': {
      if (st.step !== 'debrief') return st;
      const total = st.deals.filter((d) => d.status === 'done').length;
      return st.reveal >= total ? { ...st, phase: 'end' } : { ...st, reveal: st.reveal + 1 };
    }

    case 'finish':
      return { ...st, phase: 'end', accusations: [] };

    case 'restart':
      return {
        ...initSecretMission({ seed: a.seed, demoLimit: st.demoLimit }), phase: 'play', types: st.types,
        agents: st.agents.map((x) => ({ ...x, score: 0, mission: null, skips: 0, done: 0, caught: 0, catches: 0, misses: 0 })),
        completed: st.completed,
      };

    case 'unlock':
      return { ...st, demoLimit: null, step: st.step === 'demo' ? 'live' : st.step };
  }
}

export function leaderboard(st: SMState): Agent[] {
  return st.agents.slice().sort((x, y) => y.score - x.score || y.done - x.done || x.codename.localeCompare(y.codename));
}

/** Completed missions in the order they happened, for the debrief. */
export function completedMissions(st: SMState): { agent: Agent; mission: Mission }[] {
  return st.deals.flatMap((d) => {
    const agent = st.agents.find((x) => x.id === d.agent), mission = missionByN(d.n);
    return d.status === 'done' && agent && mission ? [{ agent, mission }] : [];
  });
}

export interface Award { title: string; blurb: string; agent: Agent }

/** Top Agent, Master of Disguise (most missions, never caught), Eagle Eye (most catches), Busted! (caught most). */
export function awards(st: SMState): Award[] {
  const best = (xs: Agent[], key: (a: Agent) => number) => xs.filter((x) => key(x) > 0).sort((p, q) => key(q) - key(p) || q.score - p.score)[0];
  const out: Award[] = [];
  const top = best(st.agents, (x) => x.score);
  if (top) out.push({ title: 'Top Agent', blurb: `${top.score} points`, agent: top });
  const disguise = best(st.agents.filter((x) => x.caught === 0), (x) => x.done);
  if (disguise) out.push({ title: 'Master of Disguise', blurb: `${disguise.done} mission${disguise.done === 1 ? '' : 's'}, never caught`, agent: disguise });
  const eagle = best(st.agents, (x) => x.catches);
  if (eagle) out.push({ title: 'Eagle Eye', blurb: `caught ${eagle.catches} agent${eagle.catches === 1 ? '' : 's'}`, agent: eagle });
  const busted = best(st.agents, (x) => x.caught);
  if (busted) out.push({ title: 'Busted!', blurb: `caught ${busted.caught} time${busted.caught === 1 ? '' : 's'}`, agent: busted });
  return out;
}

// ---------- What phones see ----------

export interface SMPublicAgent { id: string; name: string; avatar: string; codename: string; score: number; busy: boolean }
export interface SMView {
  game: 'secret-mission'; phase: SMState['phase']; step: SMState['step'];
  agents: SMPublicAgent[]; types: MissionType[];
}

/** Private to one phone: their mission and any accusation involving them. Never shown on the TV. */
export interface SMPrivate {
  codename: string;
  mission: Mission | null;
  skipsLeft: number;
  score: number;
  /** Someone thinks they know my mission: I must confirm. */
  incoming: { id: number; from: string; guess: string } | null;
  /** I accused someone and am waiting for their answer. */
  outgoing: { target: string; guess: string } | null;
  /** The latest result that involved me. */
  last: { id: number; text: string; good: boolean } | null;
}

export function publicView(st: SMState): SMView {
  return {
    game: 'secret-mission', phase: st.phase, step: st.step, types: st.types,
    agents: leaderboard(st).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar, codename: x.codename, score: x.score, busy: st.accusations.some((c) => c.target === x.id) })),
  };
}

export function privateView(st: SMState, id: string): SMPrivate | null {
  const me = st.agents.find((x) => x.id === id);
  if (!me) return null;
  const name = (aid: string | undefined) => st.agents.find((x) => x.id === aid)?.codename ?? 'An agent';
  const inc = st.accusations.find((x) => x.target === id);
  const out = st.accusations.find((x) => x.by === id);
  let last: SMPrivate['last'] = null;
  const e = st.event;
  if (e) {
    if (e.kind === 'done' && e.agent === id) last = { id: e.id, text: `Mission complete! +${MISSION_SCORING.complete}`, good: true };
    else if (e.kind === 'busted' && e.other === id) last = { id: e.id, text: `You caught ${name(e.agent)}! +${MISSION_SCORING.catch}`, good: true };
    else if (e.kind === 'busted' && e.agent === id) last = { id: e.id, text: `Busted by ${name(e.other)}! Here’s a new mission.`, good: false };
    else if (e.kind === 'miss' && e.other === id) last = { id: e.id, text: `Wrong guess about ${name(e.agent)}. ${MISSION_SCORING.wrong_accusation}`, good: false };
    else if (e.kind === 'miss' && e.agent === id) last = { id: e.id, text: `${name(e.other)} guessed wrong. Your cover holds!`, good: true };
  }
  return {
    codename: me.codename,
    mission: missionByN(me.mission) ?? null,
    skipsLeft: MAX_SKIPS - me.skips,
    score: me.score,
    incoming: inc ? { id: inc.id, from: name(inc.by), guess: inc.guess } : null,
    outgoing: out ? { target: name(out.target), guess: out.guess } : null,
    last,
  };
}

/** Leaderboard and dealt missions, mirrored into Supabase `players` and `assignments`. */
export function dbSync(st: SMState) {
  return {
    agents: st.agents.map((x) => ({ id: x.id, codename: x.codename, score: x.score })),
    assignments: st.deals.map((d) => ({ player_id: d.agent, mission_n: d.n, status: d.status })),
  };
}
