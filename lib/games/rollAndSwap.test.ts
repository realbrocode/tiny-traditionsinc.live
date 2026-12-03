import { describe, expect, it } from 'vitest';
import { initRS, rsReducer, ruleText, pickWild, RS_WILD, demoLeft, currentPlayer, nextRound, DEFAULT_SETTINGS, type RSState } from './rollAndSwap';

const play = (s: RSState = initRS()) => rsReducer(s, { type: 'start' });

describe('Roll & Swap', () => {
  it('starts on round 1 with the round intro card', () => {
    const s = play();
    expect(s.phase).toBe('play');
    expect(s.round).toBe(0);
    expect(s.card).toEqual({ kind: 'round', round: 0 });
  });

  it('a roll shows that round’s rule for the face', () => {
    const s = rsReducer(play(), { type: 'roll', face: 3, wildPick: 0 });
    expect(s.card).toMatchObject({ kind: 'rule', face: 3, text: 'Unlucky. Pass the die on.' });
    expect(s.hits[0]).toEqual([3]);
    expect(s.rollId).toBe(1);
  });

  it('a 6 in round 2 flips a wild card', () => {
    let s = rsReducer(play(), { type: 'setRound', round: 1 });
    s = rsReducer(s, { type: 'roll', face: 6, wildPick: 2 });
    expect(s.card).toMatchObject({ kind: 'wild', card: { title: 'Reindeer test' } });
    expect(s.usedWild).toEqual([2]);
  });

  it('wild cards off: a 6 in round 2 is a regular lucky rule', () => {
    let s = rsReducer(play(), { type: 'settings', patch: { wildCards: false } });
    s = rsReducer(rsReducer(s, { type: 'setRound', round: 1 }), { type: 'roll', face: 6, wildPick: 0 });
    expect(s.card?.kind).toBe('rule');
  });

  it('kids mode removes steals', () => {
    const kids = { ...DEFAULT_SETTINGS, kidsMode: true };
    expect(ruleText(1, 4, kids)).not.toMatch(/steal/i);
    expect(ruleText(2, 4, kids)).not.toMatch(/steal/i);
    expect(ruleText(1, 4, DEFAULT_SETTINGS)).toMatch(/Steal/);
  });

  it('enforces the demo roll limit and lifts it on unlock', () => {
    let s = play(initRS({ demoLimit: 2 }));
    s = rsReducer(s, { type: 'roll', face: 1, wildPick: 0 });
    s = rsReducer(s, { type: 'roll', face: 2, wildPick: 0 });
    expect(demoLeft(s)).toBe(0);
    s = rsReducer(s, { type: 'roll', face: 4, wildPick: 0 });
    expect(s.card).toEqual({ kind: 'demo' });
    expect(s.rolls).toBe(2);
    s = rsReducer(s, { type: 'unlock' });
    s = rsReducer(s, { type: 'roll', face: 4, wildPick: 0 });
    expect(s.rolls).toBe(3);
  });

  it('round 2 timer counts down and ends with time up', () => {
    let s = rsReducer(rsReducer(play(), { type: 'settings', patch: { timerSec: 2 } }), { type: 'setRound', round: 1 });
    s = rsReducer(s, { type: 'timer', op: 'start' });
    s = rsReducer(s, { type: 'tick' });
    expect(s.timerLeft).toBe(1);
    s = rsReducer(s, { type: 'tick' });
    expect(s.timerRunning).toBe(false);
    expect(s.card).toEqual({ kind: 'timeup' });
  });

  it('rotates turns, except a 6 in round 1 rolls again', () => {
    let s = rsReducer(play(), { type: 'players', players: [{ id: 'a', name: 'A', avatar: 'santa' }, { id: 'b', name: 'B', avatar: 'elf' }] });
    expect(currentPlayer(s)?.id).toBe('a');
    s = rsReducer(s, { type: 'roll', face: 6, wildPick: 0 });
    expect(currentPlayer(s)?.id).toBe('a');
    s = rsReducer(s, { type: 'roll', face: 2, wildPick: 0 });
    expect(currentPlayer(s)?.id).toBe('b');
  });

  it('keeps the current player when the roster changes', () => {
    const A = { id: 'a', name: 'A', avatar: 'santa' }, B = { id: 'b', name: 'B', avatar: 'elf' }, C = { id: 'c', name: 'C', avatar: 'star' };
    let s = rsReducer(play(), { type: 'players', players: [A, B] });
    s = rsReducer(s, { type: 'nextTurn' });
    s = rsReducer(s, { type: 'players', players: [C, A, B] });
    expect(currentPlayer(s)?.id).toBe('b');
  });

  it('tracks gifts moving between players', () => {
    let s = rsReducer(play(), { type: 'players', players: [{ id: 'a', name: 'A', avatar: 'santa' }, { id: 'b', name: 'B', avatar: 'elf' }] });
    expect(s.gifts).toHaveLength(2);
    s = rsReducer(s, { type: 'moveGift', giftId: 1, to: 'a' });
    s = rsReducer(s, { type: 'moveGift', giftId: 1, to: 'b' });
    expect(s.gifts[0].holder).toBe('b');
    expect(s.lastMove).toMatchObject({ giftId: 1, from: 'a', to: 'b' });
    expect(rsReducer(s, { type: 'moveGift', giftId: 1, to: 'nobody' })).toBe(s);
  });

  it('skips rounds that are turned off', () => {
    const settings = { ...DEFAULT_SETTINGS, rounds: [true, false, true] as [boolean, boolean, boolean] };
    expect(nextRound(settings, 0)).toBe(2);
    expect(nextRound(settings, 2)).toBeNull();
    expect(play(initRS({ settings: { rounds: [false, true, true] } })).round).toBe(1);
  });

  it('never repeats a wild card until all have been used', () => {
    const used: number[] = [];
    for (let i = 0; i < RS_WILD.length; i++) used.push(pickWild(used, Math.random));
    expect(new Set(used).size).toBe(RS_WILD.length);
  });
});
