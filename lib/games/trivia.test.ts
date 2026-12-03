import { describe, expect, it } from 'vitest';
import { TRIVIA } from '../content';
import { choicesFor, initTrivia, leaderboard, pointsFor, questionAt, roundOf, roundsOf, ROUND_SIZE, totalQuestions, triviaReducer as r, type TriviaState } from './trivia';

const P = [{ id: 'a', name: 'Sue', avatar: 'elf' }, { id: 'b', name: 'Bob', avatar: 'santa' }];
const fresh = (demoLimit: number | null = null) => r(r(initTrivia({ seed: 7, demoLimit }), { type: 'players', players: P }), { type: 'start', at: 1000 });

describe('trivia', () => {
  it('every question has four distinct choices including the answer', () => {
    expect(TRIVIA).toHaveLength(40);
    for (let q = 0; q < TRIVIA.length; q++) {
      const { choices, correct } = choicesFor(7, q, TRIVIA[q]);
      expect(new Set(choices.map((c) => c.toLowerCase())).size).toBe(4);
      expect(choices[correct]).toBe(TRIVIA[q].a);
    }
  });

  it('shuffles the answer position between games', () => {
    const spots = new Set(Array.from({ length: 10 }, (_, s) => choicesFor(s, 0, TRIVIA[0]).correct));
    expect(spots.size).toBeGreaterThan(1);
  });

  it('scores 1000 for instant, 500 at the buzzer', () => {
    expect(pointsFor(0, 20)).toBe(1000);
    expect(pointsFor(10_000, 20)).toBe(750);
    expect(pointsFor(99_000, 20)).toBe(500);
  });

  it('takes one answer per player and scores on reveal', () => {
    let st = fresh();
    const { correct } = choicesFor(7, 0, TRIVIA[0]);
    st = r(st, { type: 'answer', playerId: 'a', choice: correct, at: 1000 });
    st = r(st, { type: 'answer', playerId: 'a', choice: (correct + 1) % 4, at: 2000 }); // ignored
    st = r(st, { type: 'answer', playerId: 'b', choice: (correct + 1) % 4, at: 3000 });
    st = r(st, { type: 'answer', playerId: 'stranger', choice: correct, at: 3000 });
    expect(Object.keys(st.answers)).toEqual(['a', 'b']);
    st = r(st, { type: 'reveal' });
    expect(st.scores).toEqual({ a: 1000, b: 0 });
    expect(leaderboard(st)[0].name).toBe('Sue');
    // Answers after the reveal don't count.
    expect(r(st, { type: 'answer', playerId: 'b', choice: correct, at: 4000 })).toBe(st);
  });

  it('stops at the demo limit and resumes after unlock', () => {
    let st = fresh(2);
    st = r(r(st, { type: 'reveal' }), { type: 'next', at: 2 });
    expect(st.q).toBe(1);
    st = r(r(st, { type: 'reveal' }), { type: 'next', at: 3 });
    expect(st.step).toBe('demo');
    st = r(st, { type: 'unlock' });
    st = r(st, { type: 'next', at: 4 });
    expect(st.step).toBe('ask');
    expect(st.q).toBe(2);
  });

  it('pauses for a half-time leaderboard, then ends after question 40', () => {
    let st: TriviaState = r(fresh(), { type: 'round', round: 0, at: 0 });
    st = { ...st, q: ROUND_SIZE - 1 };
    st = r(r(st, { type: 'reveal' }), { type: 'next', at: 1 });
    expect(st.step).toBe('break');
    st = r(st, { type: 'next', at: 2 });
    expect(st.q).toBe(ROUND_SIZE);
    st = r(r({ ...st, q: 39 }, { type: 'reveal' }), { type: 'next', at: 3 });
    expect(st.phase).toBe('end');
  });

  it('keeps team scores for solo play', () => {
    let st = r(fresh(), { type: 'teams', count: 3 });
    st = r(st, { type: 'teamScore', team: 2, delta: 1 });
    st = r(st, { type: 'teamScore', team: 2, delta: 1 });
    st = r(st, { type: 'teamScore', team: 0, delta: -1 });
    expect(st.teams.map((t) => t.score)).toEqual([-1, 0, 2]);
    expect(r(st, { type: 'restart', seed: 1 }).teams.map((t) => t.score)).toEqual([0, 0, 0]);
  });

  const FAM = [
    { q: 'Where was Grandpa born?', a: 'Ohio', wrong: ['Maine', 'Texas', 'Iowa'] as [string, string, string] },
    { q: 'Who burned the turkey in 2019?', a: 'Uncle Ray', wrong: ['Mom', 'Aunt Jo', 'The dog'] as [string, string, string] },
  ];

  it('plays a family round first, then ours', () => {
    const st0 = initTrivia({ seed: 1, custom: FAM });
    expect(roundsOf(st0).map((x) => [x.name, x.start, x.size])).toEqual([['Family round', 0, 2], ['Round 1', 2, 20], ['Round 2', 22, 20]]);
    expect(totalQuestions(st0)).toBe(42);
    expect(questionAt(st0, 1).a).toBe('Uncle Ray');
    expect(questionAt(st0, 2)).toBe(TRIVIA[0]);
    let st = r(r(st0, { type: 'players', players: P }), { type: 'start', at: 0 });
    const { correct } = choicesFor(st.seed, 0, FAM[0]);
    st = r(r(st, { type: 'answer', playerId: 'a', choice: correct, at: 0 }), { type: 'reveal' });
    expect(st.scores.a).toBe(1000);
    st = r(r(r(st, { type: 'next', at: 1 }), { type: 'reveal' }), { type: 'next', at: 2 });
    expect(st.step).toBe('break');          // leaderboard after the family round
    st = r(st, { type: 'next', at: 3 });
    expect(roundOf(st, st.q)).toBe(1);
    expect(r(st, { type: 'round', round: 0, at: 4 }).q).toBe(0);
  });

  it('can play only the family questions', () => {
    let st = r(initTrivia({ seed: 1, custom: FAM, onlyMine: true }), { type: 'start', at: 0 });
    expect(roundsOf(st)).toHaveLength(1);
    st = r(r(r(r(st, { type: 'reveal' }), { type: 'next', at: 1 }), { type: 'reveal' }), { type: 'next', at: 2 });
    expect(st.phase).toBe('end');
    // "Only mine" with nothing of your own falls back to ours.
    expect(totalQuestions(initTrivia({ seed: 1, onlyMine: true }))).toBe(40);
  });
});
