import { describe, expect, it } from 'vitest';
import { initPoll, leaders, minority, mltAwards, pollReducer as r, promptIndex, tally } from './poll';

const P = [{ id: 'a', name: 'Sue', avatar: 'elf' }, { id: 'b', name: 'Bob', avatar: 'santa' }, { id: 'c', name: 'Ann', avatar: 'star' }];

describe('poll (Most Likely To / This or That)', () => {
  it('plays every prompt once, in a shuffled order', () => {
    const st = initPoll({ kind: 'mlt', count: 30, seed: 3 });
    expect([...st.order].sort((x, y) => x - y)).toEqual(Array.from({ length: 30 }, (_, i) => i));
    expect(st.order).not.toEqual(Array.from({ length: 30 }, (_, i) => i));
  });

  it('Most Likely To: votes must name a player in the room', () => {
    let st = r(r(initPoll({ kind: 'mlt', count: 5, seed: 1 }), { type: 'players', players: P }), { type: 'start' });
    st = r(st, { type: 'vote', voter: 'a', choice: 'b' });
    st = r(st, { type: 'vote', voter: 'b', choice: 'b' });
    st = r(st, { type: 'vote', voter: 'c', choice: 'zed' });       // not a player
    st = r(st, { type: 'vote', voter: 'zed', choice: 'a' });       // not a player
    st = r(st, { type: 'vote', voter: 'c', choice: 'a' });
    st = r(st, { type: 'vote', voter: 'c', choice: 'b' });         // changed their mind
    expect(tally(st)).toEqual({ b: 3 });
    st = r(st, { type: 'reveal' });
    expect(leaders(st.history[0].tally)).toEqual(['b']);
    expect(r(st, { type: 'vote', voter: 'a', choice: 'a' })).toBe(st); // locked after reveal
    expect(mltAwards(st)).toEqual([{ id: 'b', wins: 1 }]);
  });

  it('drops votes when a player leaves', () => {
    let st = r(r(initPoll({ kind: 'mlt', count: 5, seed: 1 }), { type: 'players', players: P }), { type: 'start' });
    st = r(st, { type: 'vote', voter: 'a', choice: 'c' });
    st = r(st, { type: 'vote', voter: 'b', choice: 'a' });
    st = r(st, { type: 'players', players: P.slice(0, 2) });
    expect(st.votes).toEqual({ b: 'a' });
  });

  it('This or That: phone votes plus hand counts, minority defends', () => {
    let st = r(r(initPoll({ kind: 'tot', count: 5, seed: 1 }), { type: 'players', players: P }), { type: 'start' });
    st = r(st, { type: 'vote', voter: 'a', choice: 'this' });
    st = r(st, { type: 'vote', voter: 'b', choice: 'nope' });
    st = r(st, { type: 'bump', choice: 'that', delta: 2 });
    st = r(st, { type: 'bump', choice: 'this', delta: -5 });
    expect(tally(st)).toEqual({ this: 1, that: 2 });
    expect(minority(tally(st))).toBe('this');
    expect(minority({ this: 2, that: 2 })).toBeNull();
    expect(minority({ this: 3 })).toBeNull();
  });

  it('hand counts are cleared when phones join', () => {
    let st = r(initPoll({ kind: 'tot', count: 5, seed: 1 }), { type: 'start' });
    st = r(st, { type: 'bump', choice: 'this', delta: 3 });
    st = r(st, { type: 'players', players: P });
    expect(tally(st)).toEqual({});
  });

  it('demo limit, unlock, and the end', () => {
    let st = r(initPoll({ kind: 'tot', count: 3, seed: 1, demoLimit: 2 }), { type: 'start' });
    const first = promptIndex(st);
    st = r(r(st, { type: 'reveal' }), { type: 'next' });
    expect(promptIndex(st)).not.toBe(first);
    st = r(r(st, { type: 'reveal' }), { type: 'next' });
    expect(st.step).toBe('demo');
    st = r(r(st, { type: 'unlock' }), { type: 'next' });
    expect(st.step).toBe('vote');
    st = r(r(st, { type: 'reveal' }), { type: 'next' });
    expect(st.phase).toBe('end');
  });
});
