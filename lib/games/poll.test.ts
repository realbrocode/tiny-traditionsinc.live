import { describe, expect, it } from 'vitest';
import { initPoll, interleave, leaders, minority, mltAwards, mltPrompt, NAME_PREFIX, pollReducer as r, promptIndex, tally, totPair } from './poll';
import { MOST_LIKELY_TO, THIS_OR_THAT } from '../content';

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

  it('mixes the family prompts in early, one of yours then one of ours', () => {
    expect(interleave([0, 1], [5, 6, 7])).toEqual([0, 5, 1, 6, 7]);
    const st = initPoll({ kind: 'mlt', count: MOST_LIKELY_TO.length, seed: 4, custom: ['lose Grandpa’s glasses', 'cry at a card'] });
    expect(st.order).toHaveLength(MOST_LIKELY_TO.length + 2);
    expect(st.order[0]).toBeLessThan(2);
    expect(st.order[2]).toBeLessThan(2);
    expect(mltPrompt(st, 1)).toBe('cry at a card');
    expect(mltPrompt(st, 2)).toBe(MOST_LIKELY_TO[0]);
  });

  it('can play only the family pairs', () => {
    const st = initPoll({ kind: 'tot', count: THIS_OR_THAT.length, seed: 4, custom: [['Ham', 'Turkey']], onlyMine: true });
    expect(st.order).toEqual([0]);
    expect(totPair(st)).toEqual(['Ham', 'Turkey']);
    // A restart keeps the family's pairs unless new ones are passed in.
    expect(r(st, { type: 'restart', seed: 2 }).custom).toEqual([['Ham', 'Turkey']]);
    expect(r(st, { type: 'restart', seed: 2, custom: [], onlyMine: false }).order).toHaveLength(THIS_OR_THAT.length);
  });

  it('solo with family names: tap the winner, and it counts for the awards', () => {
    let st = r(initPoll({ kind: 'mlt', count: 5, seed: 1, names: ['Sue', 'Bob'] }), { type: 'start' });
    expect(r(st, { type: 'pick', name: 'Sue' })).toBe(st);        // not before the reveal
    st = r(st, { type: 'reveal' });
    expect(r(st, { type: 'pick', name: 'Stranger' })).toBe(st);
    st = r(st, { type: 'pick', name: 'Sue' });
    expect(leaders(tally(st))).toEqual([NAME_PREFIX + 'Sue']);
    st = r(r(r(st, { type: 'next' }), { type: 'reveal' }), { type: 'pick', name: 'Sue' });
    st = r(r(r(st, { type: 'next' }), { type: 'reveal' }), { type: 'pick', name: 'Bob' });
    st = r(st, { type: 'pick', name: 'Bob' });                     // tap again to undo
    expect(mltAwards(st)).toEqual([{ id: NAME_PREFIX + 'Sue', wins: 2 }]);
  });
});
