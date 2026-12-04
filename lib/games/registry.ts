import type { SvgName } from '../svg.generated';
import type { CastId } from '../cast';

export type GameSlug =
  | 'roll-and-swap' | 'bingo' | 'trivia' | 'charades' | 'most-likely-to'
  | 'this-or-that' | 'three-in-five' | 'minute-challenges' | 'left-right' | 'treasure-hunt' | 'secret-mission'
  | 'murder-mystery';

export const ETSY_SHOP_URL = 'https://www.etsy.com/shop/TinyTraditionsInc';

export interface GameMeta {
  slug: GameSlug;
  title: string;          // "Roll & Swap"
  product: string;        // Etsy product name
  tagline: string;
  cover: SvgName[];       // 1–3 illustrations for the shelf card
  host: CastId;
  accent: 'tomato' | 'butter' | 'pine' | 'mint';
  howTo: [string, string, string];
  /** What the free demo allows. The full game unlocks with a code. */
  demo: { limit: number; unit: string };
  phones: 'none' | 'optional' | 'best';
  players: string;
  /** Sold on its own: the Party Box code does not open it. */
  premium?: true;
}

export const GAMES: GameMeta[] = [
  {
    slug: 'murder-mystery', title: 'Murder at the North Pole', product: 'Christmas Murder Mystery Party Game',
    tagline: 'A 1947 jazz club, a poisoned eggnog, and a killer at your party.', cover: ['eggnog', 'snowglobe'], host: 'nutmeg', accent: 'tomato',
    howTo: ['Open a room on the TV. Everyone joins on their phone and gets a character.', 'Read your secret dossier. Lie, gossip and swap clues over three rounds.', 'Vote for the killer. Then hear the confession.'],
    demo: { limit: 1, unit: 'round' }, phones: 'best', players: '6–12 players', premium: true,
  },
  {
    slug: 'roll-and-swap', title: 'Roll & Swap', product: 'Roll & Swap gift exchange',
    tagline: 'Roll the die, grab a gift, steal a gift.', cover: ['gift', 'santa'], host: 'santa', accent: 'tomato',
    howTo: ['Everyone brings one wrapped gift.', 'Take turns: tap ROLL and do what the card says.', 'Three rounds. After the Final Roll, unwrap!'],
    demo: { limit: 12, unit: 'rolls' }, phones: 'optional', players: '4–20 players',
  },
  {
    slug: 'bingo', title: 'Bingo', product: 'Christmas Bingo (30 cards)',
    tagline: 'Picture bingo with a caller who never loses her voice.', cover: ['snowglobe', 'star'], host: 'pepper', accent: 'pine',
    howTo: ['Hand out the printed cards, or join with phones.', 'Tap DRAW. Find the picture and daub it.', 'Five in a row? Shout BINGO and check your card.'],
    demo: { limit: 10, unit: 'calls' }, phones: 'optional', players: '2–30 players',
  },
  {
    slug: 'trivia', title: 'Trivia', product: 'Christmas Trivia (40 Q)',
    tagline: 'A game show in your living room.', cover: ['star', 'gingerbread'], host: 'nutmeg', accent: 'butter',
    howTo: ['Split into teams, or grab your phones.', 'Read the question. Pick A, B, C or D.', 'Fast and right scores the most. Two rounds of 20.'],
    demo: { limit: 5, unit: 'questions' }, phones: 'best', players: '2–20 players',
  },
  {
    slug: 'charades', title: 'Charades', product: 'Christmas Charades',
    tagline: 'Act it out. No words. Lots of flailing.', cover: ['elf', 'snowman'], host: 'juniper', accent: 'mint',
    howTo: ['Make two teams.', 'The actor sees the secret prompt and acts it out.', 'Easy is 1 point, Medium 2, Tricky 3.'],
    demo: { limit: 6, unit: 'prompts' }, phones: 'optional', players: '4+ players',
  },
  {
    slug: 'most-likely-to', title: 'Most Likely To', product: 'Who’s Most Likely To',
    tagline: 'Point fingers. Lovingly.', cover: ['reindeer', 'cookie'], host: 'nutmeg', accent: 'tomato',
    howTo: ['Read the prompt out loud.', 'On three, everyone points (or votes on their phone).', 'The winner has to explain themselves.'],
    demo: { limit: 5, unit: 'prompts' }, phones: 'best', players: '3–20 players',
  },
  {
    slug: 'this-or-that', title: 'This or That', product: 'This or That',
    tagline: 'Hot cocoa or eggnog? Choose wisely.', cover: ['mug', 'eggnog'], host: 'pepper', accent: 'butter',
    howTo: ['Two choices pop up.', 'Everyone picks a side (stand left or right, or vote).', 'The smaller side has to defend their choice.'],
    demo: { limit: 5, unit: 'rounds' }, phones: 'best', players: '2–20 players',
  },
  {
    slug: 'three-in-five', title: 'Three in Five', product: 'Three in Five',
    tagline: 'Name three things in five seconds. Easy, right?', cover: ['reindeer', 'stars'], host: 'comet', accent: 'pine',
    howTo: ['The player on the spot reads the prompt.', 'Name three in five seconds, before Comet crosses.', 'The others judge: thumbs up or down.'],
    demo: { limit: 6, unit: 'prompts' }, phones: 'optional', players: '2+ players',
  },
  {
    slug: 'minute-challenges', title: '60 Second Challenges', product: '60 Second Challenges',
    tagline: 'Silly, frantic, one minute at a time.', cover: ['candycane', 'cookie'], host: 'pepper', accent: 'tomato',
    howTo: ['Make up to 4 teams, then pick games or spin for a random one.', 'Grab the supplies, then start the 60-second timer.', 'Record scores. Highest team total wins.'],
    demo: { limit: 3, unit: 'challenges' }, phones: 'none', players: '2+ players',
  },
  {
    slug: 'left-right', title: 'Left Right', product: 'Left Right Game',
    tagline: 'Pass the gift every time you hear LEFT or RIGHT.', cover: ['gift', 'snowman'], host: 'flurry', accent: 'mint',
    howTo: ['Sit in a circle, everyone holding a gift.', 'Listen to the story.', 'Hear LEFT or RIGHT? Pass your gift that way!'],
    demo: { limit: 6, unit: 'sentences' }, phones: 'none', players: '4+ players',
  },
  {
    slug: 'treasure-hunt', title: 'Treasure Hunt', product: 'Treasure Hunt',
    tagline: 'Clues around the house, a prize at the end.', cover: ['stocking', 'star'], host: 'juniper', accent: 'butter',
    howTo: ['Pick Kids (rhymes) or Teens (riddles).', 'Grown-ups hide each card at the answer of the card before.', 'Read clue 1 and run! Tap Found it! at each spot.'],
    demo: { limit: 3, unit: 'clues' }, phones: 'none', players: 'Kids 4–10 or teens',
  },
  {
    slug: 'secret-mission', title: 'Secret Mission', product: 'Christmas Secret Mission Game',
    tagline: 'Every guest is a secret agent. Pull off your mission. Don’t get caught.', cover: ['elf', 'gifttag'], host: 'juniper', accent: 'pine',
    howTo: ['Open a room on the TV. Everyone joins on their own phone.', 'Your phone shows a secret mission. Pull it off without anyone noticing.', 'Spot someone acting odd? Catch them and guess their mission!'],
    demo: { limit: 6, unit: 'missions' }, phones: 'best', players: '4–20 players',
  },
];

export const GAME_BY_SLUG: Record<string, GameMeta> = Object.fromEntries(GAMES.map((g) => [g.slug, g]));

/** Whether the Party Box code opens this game (premium games are sold separately). */
export function inBox(slug: GameSlug): boolean {
  return !GAME_BY_SLUG[slug]?.premium;
}

export function isGameSlug(s: string): s is GameSlug {
  return s in GAME_BY_SLUG;
}

/** Games whose prompts the studio can personalize. */
export type EditableGame = 'most-likely-to' | 'this-or-that' | 'trivia';
export const EDITABLE: EditableGame[] = ['most-likely-to', 'this-or-that', 'trivia'];
export const isEditable = (g: string): g is EditableGame => (EDITABLE as string[]).includes(g);
