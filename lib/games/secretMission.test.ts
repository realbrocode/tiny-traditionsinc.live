import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../content';
import {
  awards, completedMissions, dbSync, initSecretMission, leaderboard, missionByN, privateView, publicView,
  secretMissionReducer as r, type SMAction, type SMState,
} from './secretMission';

const P = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Player${i + 1}`, avatar: 'elf' }));
const run = (st: SMState, ...as: SMAction[]) => as.reduce(r, st);
function live(n = 3, seed = 42): SMState {
  return run(initSecretMission({ seed }), { type: 'start' }, { type: 'players', players: P(n) }, { type: 'begin' });
}
const ag = (st: SMState, id: string) => st.agents.find((a) => a.id === id)!;

describe('secret mission', () => {
  it('has 60 missions of three types', () => {
    expect(MISSIONS).toHaveLength(60);
    expect(new Set(MISSIONS.map((m) => m.type))).toEqual(new Set(['Say it', 'Do it', 'Sneaky']));
  });

  it('gives every agent a unique codename and a different mission', () => {
    const st = live(6);
    expect(new Set(st.agents.map((a) => a.codename)).size).toBe(6);
    st.agents.forEach((a) => expect(a.codename).toMatch(/^Agent /));
    const ms = st.agents.map((a) => a.mission);
    expect(ms.every((m) => m !== null)).toBe(true);
    expect(new Set(ms).size).toBe(6);
  });

  it('kids mode only deals Say it and Do it', () => {
    let st = run(initSecretMission({ seed: 7 }), { type: 'start' }, { type: 'types', types: ['Say it', 'Do it'] }, { type: 'players', players: P(5) }, { type: 'begin' });
    for (let i = 0; i < 30; i++) st = r(st, { type: 'done', agent: `p${(i % 5) + 1}` });
    expect(st.deals.every((d) => missionByN(d.n)!.type !== 'Sneaky')).toBe(true);
  });

  it('done scores +2 and deals a new mission', () => {
    const st = live();
    const before = ag(st, 'p1').mission;
    const next = r(st, { type: 'done', agent: 'p1' });
    expect(ag(next, 'p1').score).toBe(2);
    expect(ag(next, 'p1').mission).not.toBe(before);
    expect(next.event).toMatchObject({ kind: 'done', agent: 'p1' });
    expect(completedMissions(next)[0].mission.n).toBe(before);
  });

  it('allows two skips and no more', () => {
    let st = live();
    st = run(st, { type: 'skip', agent: 'p1' }, { type: 'skip', agent: 'p1' });
    expect(ag(st, 'p1').skips).toBe(2);
    const m = ag(st, 'p1').mission;
    st = r(st, { type: 'skip', agent: 'p1' });
    expect(ag(st, 'p1').mission).toBe(m);
    expect(privateView(st, 'p1')!.skipsLeft).toBe(0);
  });

  it('a right catch: catcher +1, accused busted with a new mission', () => {
    let st = live();
    const old = ag(st, 'p2').mission;
    st = r(st, { type: 'accuse', by: 'p1', target: 'p2', guess: 'say jingle' });
    expect(privateView(st, 'p2')!.incoming).toMatchObject({ guess: 'say jingle' });
    expect(privateView(st, 'p1')!.outgoing).toMatchObject({ guess: 'say jingle' });
    const id = st.accusations[0].id;
    st = r(st, { type: 'verdict', agent: 'p1', accusation: id, right: true }); // only the accused can answer
    expect(st.accusations).toHaveLength(1);
    st = r(st, { type: 'verdict', agent: 'p2', accusation: id, right: true });
    expect(ag(st, 'p1')).toMatchObject({ score: 1, catches: 1 });
    expect(ag(st, 'p2')).toMatchObject({ caught: 1 });
    expect(ag(st, 'p2').mission).not.toBe(old);
    expect(st.deals.find((d) => d.n === old)).toMatchObject({ status: 'caught', by: 'p1' });
    expect(privateView(st, 'p2')!.last?.text).toMatch(/Busted/);
  });

  it('a wrong guess costs the catcher a point', () => {
    let st = live();
    st = r(st, { type: 'accuse', by: 'p1', target: 'p2', guess: 'hug' });
    st = r(st, { type: 'verdict', agent: 'p2', accusation: st.accusations[0].id, right: false });
    expect(ag(st, 'p1')).toMatchObject({ score: -1, misses: 1 });
    expect(st.event?.kind).toBe('miss');
  });

  it('rejects self, empty and duplicate accusations', () => {
    let st = live();
    expect(r(st, { type: 'accuse', by: 'p1', target: 'p1', guess: 'x' }).accusations).toHaveLength(0);
    expect(r(st, { type: 'accuse', by: 'p1', target: 'p2', guess: '  ' }).accusations).toHaveLength(0);
    st = r(st, { type: 'accuse', by: 'p1', target: 'p2', guess: 'x' });
    expect(r(st, { type: 'accuse', by: 'p3', target: 'p2', guess: 'y' }).accusations).toHaveLength(1);
    expect(r(st, { type: 'cancelAccuse', by: 'p1' }).accusations).toHaveLength(0);
  });

  it('late joiners get a mission straight away', () => {
    const st = r(live(2), { type: 'players', players: P(3) });
    expect(ag(st, 'p3').mission).not.toBeNull();
  });

  it('stops at the demo limit and resumes on unlock', () => {
    let st = run(initSecretMission({ seed: 3, demoLimit: 2 }), { type: 'start' }, { type: 'players', players: P(2) }, { type: 'begin' });
    st = run(st, { type: 'done', agent: 'p1' }, { type: 'done', agent: 'p2' });
    expect(st.step).toBe('demo');
    expect(r(st, { type: 'done', agent: 'p1' })).toBe(st);
    expect(r(st, { type: 'unlock' }).step).toBe('live');
  });

  it('debrief reveals each completed mission, then ends; awards go to the right agents', () => {
    let st = live(4);
    st = run(st, { type: 'done', agent: 'p1' }, { type: 'done', agent: 'p1' }, { type: 'done', agent: 'p3' });
    st = r(st, { type: 'accuse', by: 'p4', target: 'p3', guess: 'g' });
    st = r(st, { type: 'verdict', agent: 'p3', accusation: st.accusations[0].id, right: true });
    st = r(st, { type: 'debrief' });
    expect(st.step).toBe('debrief');
    st = run(st, { type: 'revealNext' }, { type: 'revealNext' }, { type: 'revealNext' });
    expect(st.reveal).toBe(3);
    expect(st.phase).toBe('play');
    expect(r(st, { type: 'revealNext' }).phase).toBe('end');
    const aw = Object.fromEntries(awards(st).map((a) => [a.title, a.agent.id]));
    expect(aw).toEqual({ 'Top Agent': 'p1', 'Master of Disguise': 'p1', 'Eagle Eye': 'p4', 'Busted!': 'p3' });
    expect(leaderboard(st)[0].id).toBe('p1');
  });

  it('the public view never contains mission text', () => {
    const st = live(3);
    const json = JSON.stringify(publicView(st));
    st.agents.forEach((a) => expect(json).not.toContain(missionByN(a.mission)!.text));
  });

  it('syncs agents and assignments for the database', () => {
    const st = r(live(2), { type: 'done', agent: 'p1' });
    const s = dbSync(st);
    expect(s.agents).toHaveLength(2);
    expect(s.assignments.map((x) => x.status).sort()).toEqual(['active', 'active', 'done']);
  });

  it('restart keeps agents, clears scores', () => {
    const st = r(r(live(2), { type: 'done', agent: 'p1' }), { type: 'restart', seed: 9 });
    expect(st.step).toBe('lobby');
    expect(st.agents.map((a) => a.score)).toEqual([0, 0]);
    expect(st.agents[0].codename).toMatch(/^Agent /);
  });
});
