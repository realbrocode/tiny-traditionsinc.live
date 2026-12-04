import { describe, expect, test } from 'vitest';
import storyJson from '@/content/murder-mystery.json';
import type { Story } from './mysteryStory';
import {
  initMystery, murderMysteryReducer as R, publicView, privateView, tally, outcome, missingCore, awardWinners,
  MIN_PLAYERS, MAX_CAST, type MMAction, type MMState,
} from './murderMystery';
import { withHydrate } from '../usePersistedReducer';

const story = storyJson as unknown as Story;
const P = (id: string) => ({ id, name: id.toUpperCase(), avatar: 'elf' });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const run = (st: MMState, ...acts: MMAction[]) => acts.reduce(R, st);
const lobby = (n: number) => run(initMystery({ seed: 7 }), { type: 'start' }, { type: 'load', story }, { type: 'players', players: ids(n).map(P) });
const cast = (n = 6) => run(lobby(n), { type: 'cast' });
const charOf = (st: MMState, pid: string) => st.players.find((p) => p.id === pid)!.character;
const playerOf = (st: MMState, cid: string) => st.players.find((p) => p.character === cid)!.id;
const toRound = (st: MMState, r: number) => { let s = run(st, { type: 'next' }); for (let i = 0; i < r; i++) s = run(s, { type: 'next' }); return s; };

describe('murder mystery reducer', () => {
  test('constants', () => { expect(MIN_PLAYERS).toBe(6); expect(MAX_CAST).toBe(12); });

  test('cannot cast with 5 players', () => expect(cast(5).step).toBe('lobby'));

  test('6 players get exactly the 6 core characters', () => {
    const st = cast(6);
    expect(st.step).toBe('cast');
    expect(st.players.map((p) => p.character).sort()).toEqual(['dash', 'ginger', 'holly', 'ivy', 'jack', 'nutmeg']);
  });

  test('the deal depends on the seed', () => {
    const a = run(lobby(6), { type: 'cast' }), b = run(lobby(6), { type: 'cast' }, { type: 'reshuffle', seed: 99 });
    expect(b.players.map((p) => p.character).sort()).toEqual(a.players.map((p) => p.character).sort());
    expect(b.players.map((p) => p.character)).not.toEqual(a.players.map((p) => p.character));
  });

  test('exactly one private view says killer, and it is ginger', () => {
    const st = toRound(cast(8), 1);
    const killers = st.players.filter((p) => privateView(st, p.id)!.killer);
    expect(killers.map((p) => p.character)).toEqual(['ginger']);
  });

  test("private views never contain another character's secret or clues", () => {
    let st = toRound(cast(12), 3);
    for (const p of st.players) {
      const json = JSON.stringify(privateView(st, p.id));
      for (const c of story.characters.filter((c) => c.id !== p.character)) {
        expect(json).not.toContain(c.secret);
        for (const r of [1, 2, 3] as const) for (const clue of c.clues[r]) expect(json).not.toContain(clue);
      }
      expect(json).not.toContain(story.solution.confession);
    }
    st = run(st, { type: 'next' });
    expect(st.step).toBe('accuse');
  });

  test('publicView never reveals the killer before reveal', () => {
    let st = cast(6);
    for (let i = 0; i < 5; i++) {
      const v = publicView(st);
      expect(v.result).toBeNull();
      const json = JSON.stringify(v);
      expect(json).not.toContain(story.solution.confession);
      expect(json).not.toContain('"killer"');
      for (const c of story.characters) expect(json).not.toContain(c.secret);
      st = run(st, { type: 'next' });
    }
  });

  test('clues release by round', () => {
    const r1 = toRound(cast(6), 1), pid = playerOf(r1, 'holly');
    expect(privateView(r1, pid)!.character!.clues).toEqual({ 1: story.characters[0].clues[1], 2: [], 3: [] });
    const r2 = run(r1, { type: 'next' });
    expect(privateView(r2, pid)!.character!.clues[2]).toEqual(story.characters[0].clues[2]);
    expect(privateView(r2, pid)!.character!.clues[3]).toEqual([]);
  });

  test('no clues before round 1', () => {
    const st = run(cast(6), { type: 'next' });
    expect(st.step).toBe('intro');
    const c = privateView(st, 'p1')!.character!;
    expect([...c.clues[1], ...c.clues[2], ...c.clues[3]]).toEqual([]);
  });

  test('late joiner gets an optional character; 13th becomes watcher', () => {
    let st = cast(11);
    st = run(st, { type: 'players', players: ids(12).map(P) });
    expect(charOf(st, 'p12')).not.toBeNull();
    expect(new Set(st.players.map((p) => p.character)).size).toBe(12);
    st = run(st, { type: 'players', players: ids(13).map(P) });
    expect(charOf(st, 'p13')).toBeNull();
    expect(privateView(st, 'p13')!.character).toBeNull();
  });

  test('rejoin keeps the same character', () => {
    let st = cast(6);
    const before = charOf(st, 'p3');
    st = run(st, { type: 'players', players: ids(6).filter((i) => i !== 'p3').map(P) });
    st = run(st, { type: 'players', players: ids(6).map(P) });
    expect(charOf(st, 'p3')).toBe(before);
  });

  test('reassign moves a dossier', () => {
    let st = cast(7);
    const ginger = playerOf(st, 'ginger');
    const other = st.players.find((p) => p.id !== ginger)!.id;
    st = run(st, { type: 'reassign', character: 'ginger', to: other });
    expect(charOf(st, other)).toBe('ginger');
    expect(charOf(st, ginger)).toBeNull();
    expect(privateView(st, other)!.killer).toBe(true);
  });

  test('missingCore lists core characters whose player left', () => {
    let st = cast(6);
    const gone = st.players.find((p) => p.character === 'ivy')!.id;
    st = run(st, { type: 'players', players: ids(6).filter((i) => i !== gone).map(P) });
    expect(missingCore(st)).toEqual(['ivy']);
  });

  test('last vote counts; votes before accuse and after close are ignored', () => {
    let st = toRound(cast(6), 3);
    st = run(st, { type: 'vote', voter: 'p1', suspect: 'holly', at: 1 });
    expect(st.votes).toEqual({});
    st = run(st, { type: 'next' });
    st = run(st, { type: 'vote', voter: 'p1', suspect: 'holly', at: 1 }, { type: 'vote', voter: 'p1', suspect: 'jack', at: 2 });
    expect(st.votes.p1.suspect).toBe('jack');
    st = run(st, { type: 'closeVoting' }, { type: 'vote', voter: 'p1', suspect: 'ivy', at: 3 });
    expect(st.step).toBe('reveal');
    expect(st.votes.p1.suspect).toBe('jack');
  });

  test('ginger strictly most votes → caught; tie at top → got away', () => {
    const accuse = toRound(cast(6), 4);
    const vote = (s: MMState, v: [string, string][]) => run(s, ...v.map(([voter, suspect], i) => ({ type: 'vote', voter, suspect, at: i }) as MMAction), { type: 'closeVoting' });
    const won = vote(accuse, [['p1', 'ginger'], ['p2', 'ginger'], ['p3', 'holly']]);
    expect(outcome(won)).toEqual({ caught: true, accused: ['ginger'] });
    expect(tally(won)[0]).toEqual({ character: 'ginger', votes: 2 });
    const tie = vote(accuse, [['p1', 'ginger'], ['p2', 'holly']]);
    expect(outcome(tie).caught).toBe(false);
    const v = publicView(won);
    expect(v.result!.caught).toBe(true);
    expect(v.result!.killer).toBe('ginger');
    expect(v.result!.confession).toBe(story.solution.confession);
    expect(publicView(tie).result!.confession).toBe(story.solution.gotAway);
    expect(privateView(won, playerOf(won, 'ginger'))!.caught).toBe(true);
    expect(privateView(won, playerOf(won, 'holly'))!.caught).toBeNull();
  });

  test('awards: self-votes ignored; detective = ginger voters by time', () => {
    let st = toRound(cast(6), 4);
    st = run(st,
      { type: 'vote', voter: 'p4', suspect: 'ginger', at: 5 },
      { type: 'vote', voter: 'p2', suspect: 'ginger', at: 3 },
      { type: 'vote', voter: 'p1', suspect: 'holly', at: 1 },
      { type: 'closeVoting' }, { type: 'awards' },
      { type: 'awardVote', voter: 'p1', kind: 'performance', target: 'p1' },
      { type: 'awardVote', voter: 'p1', kind: 'performance', target: 'p3' },
      { type: 'awardVote', voter: 'p2', kind: 'performance', target: 'p3' },
      { type: 'awardVote', voter: 'p3', kind: 'dressed', target: 'p5' },
    );
    expect(st.step).toBe('awards');
    expect(awardWinners(st)).toEqual({ detective: ['p2', 'p4'], performance: ['p3'], dressed: ['p5'] });
    expect(publicView(st).winners).toEqual(awardWinners(st));
  });

  test('hydrate round-trip restores step, round, opened, story', () => {
    let st = toRound(cast(6), 2);
    st = run(st, { type: 'open', exhibit: 'A' }, { type: 'open', exhibit: 'B' }, { type: 'open', exhibit: 'D' });
    expect(st.opened).toEqual(['A', 'B']);
    const back = withHydrate(R)(initMystery(), { type: '__hydrate', state: JSON.parse(JSON.stringify(st)) } as never);
    expect(back.step).toBe('round');
    expect(back.round).toBe(2);
    expect(back.opened).toEqual(['A', 'B']);
    expect(back.story!.title).toBe(story.title);
  });

  test('restart keeps the story and players, clears the game', () => {
    let st = toRound(cast(6), 2);
    st = run(st, { type: 'restart', seed: 3 });
    expect(st.step).toBe('lobby');
    expect(st.story).not.toBeNull();
    expect(st.players.every((p) => p.character === null)).toBe(true);
  });
  test('the killer comes from the story, not from the code', () => {
    // Move the guilt to Holly in a copy of the story: outcome and reveal must follow it.
    const twisted = {
      ...story,
      characters: story.characters.map((c) => ({ ...c, killer: c.id === 'holly' ? true : undefined })),
      solution: { ...story.solution, killer: 'holly' },
    } as unknown as Story;
    let st = run(initMystery({ seed: 7 }), { type: 'start' }, { type: 'load', story: twisted }, { type: 'players', players: ids(6).map(P) }, { type: 'cast' });
    st = toRound(st, 4);
    st = run(st, { type: 'vote', voter: 'p1', suspect: 'holly', at: 1 }, { type: 'closeVoting' });
    expect(outcome(st).caught).toBe(true);
    expect(publicView(st).result!.killer).toBe('holly');
    expect(awardWinners(st).detective).toEqual(['p1']);
  });

  test("the killer can't win Sharpest Detective by voting for themself", () => {
    let st = toRound(cast(6), 4);
    const g = playerOf(st, 'ginger');
    const other = st.players.find((p) => p.id !== g)!.id;
    st = run(st, { type: 'vote', voter: g, suspect: 'ginger', at: 1 }, { type: 'vote', voter: other, suspect: 'ginger', at: 2 }, { type: 'closeVoting' });
    expect(awardWinners(st).detective).toEqual([other]);
  });
});
