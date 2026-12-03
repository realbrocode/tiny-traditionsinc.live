import { describe, expect, it } from 'vitest';
import { TRIVIA } from '../content';
import { choicesFor, initTrivia, leaderboard, pointsFor, ROUND_SIZE, triviaReducer as r, type TriviaState } from './trivia';

const P = [{ id: 'a', name: 'Sue', avatar: 'elf' }, { id: 'b', name: 'Bob', avatar: 'santa' }];
const fresh = (demoLimit: number | null = null) => r(r(initTrivia({ seed: 7, demoLimit }), { type: 'players', players: P }), { type: 'start', at: 1000 });

describe('trivia', () => {
  it('every question has four distinct choices including the answer', () => {
    expect(TRIVIA).toHaveLength(40);
    for (let q = 0; q < TRIVIA.length; q++) {
      const { choices, correct } = choicesFor(7, q);
      expect(new Set(choices.map((c) => c.toLowerCase())).size).toBe(4);
      expect(choices[correct]).toBe(TRIVIA[q].a);
    }
  });

  it('shuffles the answer position between games', () => {
    const spots = new Set(Array.from({ length: 10 }, (_, s) => choicesFor(s, 0).correct));
    expect(spots.size).toBeGreaterThan(1);
  });

  it('scores 1000 for instant, 500 at the buzzer', () => {
    expect(pointsFor(0, 20)).toBe(1000);
    expect(pointsFor(10_000, 20)).toBe(750);
    expect(pointsFor(99_000, 20)).toBe(500);
  });

  it('takes one answer per player and scores on reveal', () => {
    let st = fresh();
    const { correct } = choicesFor(7, 0);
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
});
