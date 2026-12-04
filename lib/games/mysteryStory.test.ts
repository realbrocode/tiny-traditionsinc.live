import { describe, expect, test } from 'vitest';
import storyJson from '@/content/murder-mystery.json';
import teaserJson from '@/content/murder-mystery-demo.json';
import { validateStory, validateTeaser, type Story, type StoryTeaser } from './mysteryStory';

const story = storyJson as unknown as Story;
const teaser = teaserJson as unknown as StoryTeaser;

describe('murder mystery story', () => {
  test('the story is valid', () => expect(validateStory(story)).toEqual([]));

  test('6 core + 6 optional, ids unique', () => {
    expect(story.characters.filter((c) => c.core).map((c) => c.id).sort()).toEqual(['dash', 'ginger', 'holly', 'ivy', 'jack', 'nutmeg']);
    expect(story.characters).toHaveLength(12);
    expect(new Set(story.characters.map((c) => c.id)).size).toBe(12);
  });

  test('exactly one killer, ginger, core', () =>
    expect(story.characters.filter((c) => c.killer).map((c) => c.id)).toEqual(['ginger']));

  test('exhibits A in round 1, B and C in round 2, D in round 3', () =>
    expect(story.exhibits.map((e) => `${e.id}${e.round}`)).toEqual(['A1', 'B2', 'C2', 'D3']));

  test('validateStory reports a knows[] pointing at an unknown id', () =>
    expect(validateStory({
      ...story,
      characters: story.characters.map((c) => (c.id === 'holly' ? { ...c, knows: [{ about: 'nobody', text: 'x' }] } : c)),
    })).toContain('holly.knows: unknown character "nobody"'));

  test('validateStory reports a knows[] about yourself', () =>
    expect(validateStory({
      ...story,
      characters: story.characters.map((c) => (c.id === 'jack' ? { ...c, knows: [{ about: 'jack', text: 'x' }] } : c)),
    })).toContain('jack.knows: about itself'));

  test('validateStory reports a core character missing clues in a round', () =>
    expect(validateStory({
      ...story,
      characters: story.characters.map((c) => (c.id === 'ivy' ? { ...c, clues: { ...c.clues, 2: [] } } : c)),
    })).toContain('ivy.clues: round 2 is empty'));

  test('validateStory reports an exhibit round mismatch', () =>
    expect(validateStory({
      ...story,
      exhibits: story.exhibits.map((e) => (e.id === 'D' ? { ...e, round: 1 as const } : e)),
    })).toContain('exhibit D: expected round 3, got 1'));

  test('teaser is spoiler-free', () => {
    expect(validateTeaser(teaser)).toEqual([]);
    const txt = JSON.stringify(teaser).toLowerCase();
    expect(txt).not.toContain('killer');
    expect(txt).not.toContain('confess');
    for (const c of story.characters.filter((x) => x.id !== 'snowy')) expect(JSON.stringify(teaser)).not.toContain(c.secret);
    expect(JSON.stringify(teaser)).not.toContain(story.exhibits.find((e) => e.id === 'D')!.text);
  });

  test('no gore words anywhere', () => {
    const txt = JSON.stringify(story).toLowerCase();
    for (const w of ['blood', 'stab', 'gore', 'corpse']) expect(txt).not.toContain(w);
  });
});
