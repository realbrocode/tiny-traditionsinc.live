// Typed access to the final game copy in content/*.json.
import rollAndSwap from '@/content/roll-and-swap.json';
import bingo from '@/content/bingo.json';
import trivia from '@/content/trivia.json';
import charades from '@/content/charades.json';
import mostLikelyTo from '@/content/most-likely-to.json';
import thisOrThat from '@/content/this-or-that.json';
import threeInFive from '@/content/three-in-five.json';
import minuteChallenges from '@/content/minute-challenges.json';
import leftRight from '@/content/left-right.json';
import treasureHunt from '@/content/treasure-hunt.json';
import triviaChoices from '@/content/trivia-choices.json';
import type { SvgName } from './svg.generated';

export interface RollRound { tag: string; name: string; how: string; rules: string[] }
export interface WildCard { title: string; text: string }
export interface TriviaQuestion { q: string; a: string; wrong: [string, string, string] }
export interface Challenge { name: string; supplies: string; how: string }
export interface Clue { clue: string; hide_at: string }

export const ROLL_AND_SWAP = rollAndSwap as { rounds: RollRound[]; wild_cards: WildCard[] };
export const BINGO_WORDS: string[] = bingo.words;

/** Trivia: the final Q&A plus three human-checkable wrong answers per question. */
export const TRIVIA: TriviaQuestion[] = trivia.questions.map((q, i) => {
  const w = (triviaChoices as { wrong: string[][] }).wrong[i];
  if (!w || w.length !== 3) throw new Error(`trivia-choices.json is missing wrong answers for question ${i + 1}`);
  return { ...q, wrong: [w[0], w[1], w[2]] };
});

export const CHARADES = charades.levels as { Easy: string[]; Medium: string[]; Tricky: string[] };
export const MOST_LIKELY_TO: string[] = mostLikelyTo.prompts;
export const THIS_OR_THAT = thisOrThat.pairs as [string, string][];
export const THREE_IN_FIVE: string[] = threeInFive.prompts;
export const MINUTE_CHALLENGES: Challenge[] = minuteChallenges.challenges;
export const LEFT_RIGHT_STORY: string = leftRight.story;
export const TREASURE_HUNT: Clue[] = treasureHunt.clues;

/** Picture-bingo: every word in bingo.json mapped to an illustration in our style. */
export const BINGO_ART: Record<string, SvgName> = {
  Santa: 'santa', Reindeer: 'reindeer', Snowman: 'snowman', Stocking: 'stocking',
  'Candy Cane': 'candycane', Gingerbread: 'gingerbread', Sleigh: 'sleigh', Elf: 'elf',
  Star: 'star', Wreath: 'wreath', Mistletoe: 'mistletoe', Ornament: 'ornament',
  'Hot Cocoa': 'mug', Snowflake: 'snowflake', Presents: 'gift', Bells: 'bell',
  Carols: 'carols', Fireplace: 'fireplace', Cookies: 'cookie', Lights: 'lights',
  Tree: 'tree', Angel: 'angel', Scarf: 'scarf', Mittens: 'mitten', Holly: 'holly',
  Ribbon: 'ribbon', 'North Pole': 'northpole', Chimney: 'chimney', Nutcracker: 'nutcracker',
  'Pine Cone': 'pinecone', Bow: 'bow', Sweater: 'sweater', 'Toy Shop': 'toyshop',
  'Snow Globe': 'snowglobe', Candle: 'candle', Eggnog: 'eggnog', Penguin: 'penguin',
  'Polar Bear': 'polarbear', Sled: 'sled', Tinsel: 'tinsel', 'Gift Tag': 'gifttag',
  Stars: 'stars', Pajamas: 'pajamas', Garland: 'garland', Icicle: 'icicle',
};
