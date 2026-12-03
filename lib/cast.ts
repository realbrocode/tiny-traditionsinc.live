import type { SvgName } from './svg.generated';

export type CastId = 'santa' | 'pepper' | 'nutmeg' | 'juniper' | 'flurry' | 'comet';

export interface CastMember {
  id: CastId;
  name: string;
  svg: SvgName;
  species: string;
  role: string;
  /** Voice lines the character can say on screen. Keep them short and warm. */
  lines: { hello: string[]; cheer: string[]; oops: string[] };
}

export const CAST: Record<CastId, CastMember> = {
  santa: {
    id: 'santa', name: 'Santa', svg: 'santa', species: 'Santa', role: 'Hosts Round 1',
    lines: {
      hello: ['Ho ho ho! Gather round, everyone.', 'Welcome to the Tiny Village!'],
      cheer: ['Ho ho ho! Splendid!', 'Now that is the Christmas spirit!'],
      oops: ['Oh dear, oh dear.', 'Even my elves get that one wrong.'],
    },
  },
  pepper: {
    id: 'pepper', name: 'Pepper', svg: 'penguin', species: 'penguin', role: 'Round 2 and timers',
    lines: {
      hello: ['Pepper here! Let’s make some chaos.', 'Ready? I was born ready.'],
      cheer: ['Waddle waddle, WINNER!', 'Ooh, spicy!'],
      oops: ['Not yet! Nice try though.', 'Hold your penguins!'],
    },
  },
  nutmeg: {
    id: 'nutmeg', name: 'Nutmeg', svg: 'gingerbread', species: 'gingerbread', role: 'Final rounds and results',
    lines: {
      hello: ['The moment we’ve all been waiting for…', 'Places, everyone. Places!'],
      cheer: ['Bravo! Simply crumbtastic!', 'I may cry icing.'],
      oops: ['A tragedy. A true tragedy.', 'The drama! The suspense!'],
    },
  },
  juniper: {
    id: 'juniper', name: 'Juniper', svg: 'elf', species: 'elf', role: 'Wild cards and twists',
    lines: {
      hello: ['Psst. I’ve got a little twist for you.', 'Juniper’s here. Hide your gifts!'],
      cheer: ['Hee hee! Perfect mischief.', 'Oh, I like you.'],
      oops: ['Whoopsie! My fault. Probably.', 'Plot twist!'],
    },
  },
  flurry: {
    id: 'flurry', name: 'Flurry', svg: 'snowman', species: 'snowman', role: 'Welcomes everyone, hosts the end',
    lines: {
      hello: ['Hello, friends. Come in from the cold.', 'Take a breath. This is going to be fun.'],
      cheer: ['Lovely. Just lovely.', 'That warmed my snowy heart.'],
      oops: ['No worries at all. Try again.', 'Easy does it.'],
    },
  },
  comet: {
    id: 'comet', name: 'Comet', svg: 'reindeer', species: 'reindeer', role: 'Countdowns',
    lines: {
      hello: ['Comet! Fastest hooves in the village!', 'On your marks…'],
      cheer: ['Zoom! That was quick!', 'Hoof-five!'],
      oops: ['Too slow! Next time.', 'Ooh, so close!'],
    },
  },
};

export const CAST_LIST: CastMember[] = Object.values(CAST);

/** Avatars a phone player can pick: the cast plus a few village friends. */
export const AVATARS: SvgName[] = [
  'santa', 'penguin', 'gingerbread', 'elf', 'snowman', 'reindeer',
  'polarbear', 'angel', 'nutcracker', 'star', 'mug', 'eggnog',
];

export function pick<T>(arr: readonly T[], rand: () => number = Math.random): T {
  return arr[Math.floor(rand() * arr.length)];
}
