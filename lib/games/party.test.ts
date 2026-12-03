import { describe, expect, it } from 'vitest';
import { CHARADES, LEFT_RIGHT_STORY, THREE_IN_FIVE, MINUTE_CHALLENGES, TREASURE_HUNT } from '../content';
import { charadesReducer as cr, initCharades, promptText, actorOf } from './charades';
import { fiveReducer as fr, initFive, judgeResult, onSpot, prompt } from './threeInFive';
import { minuteReducer as mr, initMinute, supplyList, totals, current } from './minute';
import { lrReducer as lr, initLR, tokenize, SENTENCES, TOTAL_WORDS, wordDelay } from './leftRight';
import { huntReducer as hr, initHunt, setupList, playable, clueText, hintText, answerFor } from './treasureHunt';

const P = [{ id: 'a', name: 'Sue', avatar: 'elf' }, { id: 'b', name: 'Bob', avatar: 'santa' }, { id: 'c', name: 'Ann', avatar: 'star' }];

describe('charades', () => {
  it('scores 1/2/3 by level for the team on turn and rotates teams', () => {
    let st = cr(initCharades({ seed: 2 }), { type: 'start' });
    st = cr(st, { type: 'go', level: 'Tricky', at: 0 });
    expect(CHARADES.Tricky).toContain(promptText(st));
    const first = promptText(st);
    st = cr(st, { type: 'got' });
    expect(promptText(st)).not.toBe(first);
    st = cr(st, { type: 'skip' });
    st = cr(st, { type: 'got' });
    expect(st.teams.map((t) => t.score)).toEqual([6, 0]);
    expect(st.got).toHaveLength(2);
    expect(st.skipped).toHaveLength(1);
    st = cr(cr(st, { type: 'timeUp' }), { type: 'nextTeam' });
    expect(st.team).toBe(1);
    st = cr(cr(st, { type: 'go', level: 'Easy', at: 0 }), { type: 'got' });
    expect(st.teams.map((t) => t.score)).toEqual([6, 1]);
  });

  it('never repeats a prompt until the level runs out', () => {
    let st = cr(cr(initCharades({ seed: 5 }), { type: 'start' }), { type: 'go', level: 'Easy', at: 0 });
    const seen = new Set<string>();
    for (let i = 0; i < CHARADES.Easy.length; i++) { seen.add(promptText(st)!); st = cr(st, { type: 'skip' }); }
    expect(seen.size).toBe(CHARADES.Easy.length);
  });

  it('stops at the demo limit and rotates the phone actor', () => {
    let st = cr(cr(initCharades({ seed: 1, demoLimit: 2 }), { type: 'players', players: P }), { type: 'start' });
    expect(actorOf(st)?.name).toBe('Sue');
    st = cr(st, { type: 'go', level: 'Easy', at: 0 });
    st = cr(cr(st, { type: 'got' }), { type: 'got' });
    expect(st.step).toBe('demo');
    st = cr(cr(st, { type: 'unlock' }), { type: 'nextTeam' });
    expect(actorOf(st)?.name).toBe('Bob');
  });
});

describe('three in five', () => {
  it('judges vote, majority decides, the player on the spot rotates', () => {
    let st = fr(fr(initFive({ seed: 3 }), { type: 'players', players: P }), { type: 'start' });
    expect(THREE_IN_FIVE).toContain(prompt(st));
    expect(onSpot(st)?.id).toBe('a');
    st = fr(fr(st, { type: 'go' }), { type: 'stop' });
    st = fr(st, { type: 'judge', judge: 'a', ok: true }); // can't judge yourself
    st = fr(st, { type: 'judge', judge: 'b', ok: true });
    st = fr(st, { type: 'judge', judge: 'c', ok: false });
    expect(Object.keys(st.judges)).toEqual(['b', 'c']);
    expect(judgeResult(st)).toBe(true); // a tie goes to the player
    st = fr(st, { type: 'verdict', ok: true });
    expect(st.scores).toEqual({ a: 1 });
    st = fr(st, { type: 'next' });
    expect(onSpot(st)?.id).toBe('b');
  });

  it('harder mode asks for four after a streak of three', () => {
    let st = fr(initFive({ seed: 3 }), { type: 'start' });
    for (let i = 0; i < 3; i++) st = fr(fr(fr(st, { type: 'go' }), { type: 'verdict', ok: true }), { type: 'next' });
    expect(st.need).toBe(4);
    expect(st.tally).toEqual({ ok: 3, miss: 0 });
    st = fr(st, { type: 'harder', on: false });
    expect(st.need).toBe(3);
  });

  it('demo limit', () => {
    let st = fr(initFive({ seed: 3, demoLimit: 2 }), { type: 'start' });
    st = fr(fr(fr(st, { type: 'go' }), { type: 'verdict', ok: false }), { type: 'next' });
    expect(st.step).toBe('ready');
    st = fr(fr(fr(st, { type: 'go' }), { type: 'verdict', ok: false }), { type: 'next' });
    expect(st.step).toBe('demo');
  });
});

describe('60 second challenges', () => {
  it('builds a lineup, runs the clock and totals the scores', () => {
    let st = mr(initMinute(), { type: 'start' });
    st = mr(st, { type: 'toggle', challenge: 0 });          // remove the first
    st = mr(st, { type: 'move', challenge: 5, dir: -1 });
    expect(st.lineup).toEqual([1, 2, 3, 5, 4]);
    st = mr(mr(st, { type: 'addContestant', name: 'Sue' }), { type: 'addContestant', name: ' sue ' }); // duplicate ignored
    st = mr(st, { type: 'addContestant', name: 'Bob' });
    expect(st.contestants.map((c) => c.name)).toEqual(['Sue', 'Bob']);
    st = mr(mr(st, { type: 'lineupDone' }), { type: 'go' });
    expect(st.step).toBe('run');
    for (let i = 0; i < 60; i++) st = mr(st, { type: 'tick' });
    expect(st.step).toBe('score');
    st = mr(mr(st, { type: 'score', id: 'c1', points: 7 }), { type: 'score', id: 'c2', points: 9 });
    st = mr(mr(mr(st, { type: 'next' }), { type: 'go' }), { type: 'stop' });
    st = mr(st, { type: 'score', id: 'c1', points: 5 });
    expect(totals(st).map((t) => [t.name, t.total])).toEqual([['Sue', 12], ['Bob', 9]]);
  });

  it('demo allows three challenges', () => {
    let st = mr(mr(initMinute({ demoLimit: 3 }), { type: 'start' }), { type: 'lineupDone' });
    for (let i = 0; i < 3; i++) st = mr(mr(mr(st, { type: 'go' }), { type: 'stop' }), { type: 'next' });
    expect(mr(st, { type: 'go' }).step).toBe('demo');
  });

  it('splits the supplies list', () => {
    expect(supplyList('Candy canes, a table')).toEqual(['Candy canes', 'A table']);
  });

  it('has 20 games and up to 4 teams', () => {
    expect(MINUTE_CHALLENGES).toHaveLength(20);
    let st = mr(initMinute(), { type: 'start' });
    for (const n of ['Elves', 'Reindeer', 'Snowmen', 'Penguins', 'Grinches']) st = mr(st, { type: 'addContestant', name: n });
    expect(st.contestants.map((c) => c.name)).toEqual(['Elves', 'Reindeer', 'Snowmen', 'Penguins']);
  });

  it('the random spinner puts its pick up next', () => {
    let st = mr(initMinute(), { type: 'start' });
    st = mr(st, { type: 'random', challenge: 17 });
    expect(st.step).toBe('card');
    expect(current(st).name).toBe(MINUTE_CHALLENGES[17].name);
    st = mr(mr(mr(st, { type: 'go' }), { type: 'stop' }), { type: 'random', challenge: 3 });
    expect(st.pos).toBe(1);
    expect(current(st).name).toBe(MINUTE_CHALLENGES[3].name);
    expect(st.lineup.filter((c) => c === 3)).toHaveLength(1);
    expect(mr(st, { type: 'random', challenge: 17 })).toBe(st); // already played
  });
});

describe('left right', () => {
  it('finds every LEFT and RIGHT cue in the story', () => {
    const cues = (LEFT_RIGHT_STORY.match(/\b(LEFT|RIGHT)\b/g) ?? []).length;
    expect(SENTENCES.flat().filter((w) => w.dir).length).toBe(cues);
    expect(tokenize('He went LEFT. Then “RIGHT!” she said.').map((s) => s.map((w) => w.dir).filter(Boolean))).toEqual([['left'], ['right']]);
  });

  it('reads word by word, counts passes and ends', () => {
    let st = lr(initLR(), { type: 'start' });
    for (let i = 0; i < TOTAL_WORDS + SENTENCES.length; i++) st = lr(st, { type: 'step' });
    expect(st.phase).toBe('end');
    expect(st.passes).toBe(SENTENCES.flat().filter((w) => w.dir).length);
  });

  it('pauses at the demo limit', () => {
    let st = lr(initLR({ demoLimit: 1 }), { type: 'start' });
    for (let i = 0; i <= SENTENCES[0].length; i++) st = lr(st, { type: 'step' });
    expect(st.sentence).toBe(1);
    expect(st.playing).toBe(false);
    expect(lr(st, { type: 'play' }).playing).toBe(false);
    expect(lr(lr(st, { type: 'unlock' }), { type: 'play' }).playing).toBe(true);
  });

  it('lingers on cue words', () => {
    expect(wordDelay({ text: 'LEFT', dir: 'left' }, 120)).toBeGreaterThan(wordDelay({ text: 'the', dir: null }, 120));
  });
});

describe('treasure hunt', () => {
  it('has kids and teens levels of 10 cards', () => {
    expect(TREASURE_HUNT.kids).toHaveLength(10);
    expect(TREASURE_HUNT.teens).toHaveLength(10);
  });

  it('setup chains card N to the answer of card N−1, and the gift goes where the grown-up says', () => {
    let st = hr(hr(initHunt(), { type: 'start' }), { type: 'level', level: 'teens' });
    let list = setupList(st);
    expect(list[0]).toEqual({ text: 'Hide card 2 at', spot: 'a mirror' });
    expect(list[9].text).toBe('Hide the gift at');
    st = hr(st, { type: 'prize', spot: 'the garage' });
    list = setupList(st);
    expect(list[9].spot).toBe('the garage');
    expect(clueText(st, 9)).toContain('the garage!');
  });

  it('hints show the first letter, then the answer', () => {
    expect(hintText('the fridge', 1)).toBe('It starts with F: F _ _ _ _ _');
    expect(hintText('a pair of shoes', 1)).toMatch(/^It starts with S/);
    expect(hintText('the fridge', 2)).toBe('It’s the fridge.');
    let st = hr(hr(hr(initHunt(), { type: 'start' }), { type: 'level', level: 'kids' }), { type: 'hunt', now: 1000 });
    st = hr(hr(hr(st, { type: 'hint' }), { type: 'hint' }), { type: 'hint' });
    expect(st.hint).toBe(2);
    expect(answerFor(st, 0)).toBe('the fridge');
    st = hr(st, { type: 'found', now: 2000 });
    expect(st).toMatchObject({ clue: 1, hint: 0, hints: 2 });
  });

  it('plays through to the treasure with a timer; the demo stops early', () => {
    let st = hr(hr(hr(initHunt(), { type: 'start' }), { type: 'level', level: 'kids' }), { type: 'hunt', now: 1000 });
    for (let i = 0; i < 10; i++) st = hr(st, { type: 'found', now: 61_000 });
    expect(st.phase).toBe('end');
    expect((st.endedAt! - st.startedAt!) / 1000).toBe(60);

    let d = hr(hr(hr(initHunt({ demoLimit: 3 }), { type: 'start' }), { type: 'level', level: 'kids' }), { type: 'hunt', now: 0 });
    expect(playable(d)).toBe(3);
    d = hr(hr(hr(d, { type: 'found', now: 1 }), { type: 'found', now: 2 }), { type: 'found', now: 3 });
    expect(d.mode).toBe('demo');
    d = hr(d, { type: 'unlock' });
    expect(d).toMatchObject({ mode: 'hunt', clue: 3 });
  });
});
