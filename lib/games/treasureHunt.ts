// Treasure Hunt: pick Kids (rhymes) or Teens (riddles), a setup checklist for grown-ups,
// then clue-by-clue play with hints and a timer. Card N is hidden at the answer of card N−1;
// the gift waits wherever the grown-up chooses (the blank on the last card).
import { TREASURE_HUNT, type Clue, type HuntLevel } from '../content';

export interface HuntState {
  phase: 'intro' | 'play' | 'end';
  mode: 'level' | 'setup' | 'hunt' | 'demo';
  level: HuntLevel;
  prizeSpot: string;           // where the grown-up hid the gift
  hidden: boolean[];           // setup checklist, one per card after the first, plus the gift
  clue: number;                // card being solved
  hint: 0 | 1 | 2;             // 1 = first letter, 2 = full answer
  hints: number;               // hints used this hunt
  startedAt: number | null;    // ms, when the hunt started
  endedAt: number | null;
  foundId: number;
  demoLimit: number | null;
}

export type HuntAction =
  | { type: 'start' }
  | { type: 'level'; level: HuntLevel }
  | { type: 'prize'; spot: string }
  | { type: 'hide'; item: number; on: boolean }
  | { type: 'hunt'; now: number }
  | { type: 'setup' }
  | { type: 'pickLevel' }
  | { type: 'hint' }
  | { type: 'found'; now: number }
  | { type: 'back' }
  | { type: 'finish'; now: number }
  | { type: 'restart' }
  | { type: 'unlock' };

export const LEVELS: { id: HuntLevel; title: string; blurb: string }[] = [
  { id: 'kids', title: 'Kids', blurb: '10 rhyming clues. Ages 4–10.' },
  { id: 'teens', title: 'Teens', blurb: '10 brain-teasing riddles. Ages 11+.' },
];

export function initHunt(opts: { demoLimit?: number | null } = {}): HuntState {
  return {
    phase: 'intro', mode: 'level', level: 'kids', prizeSpot: '', hidden: [], clue: 0, hint: 0, hints: 0,
    startedAt: null, endedAt: null, foundId: 0, demoLimit: opts.demoLimit ?? null,
  };
}

export const cluesFor = (level: HuntLevel): Clue[] => TREASURE_HUNT[level];
export const BLANK = /_{3,}/;

/** The last card has a blank for the gift's hiding place. */
export function clueText(st: HuntState, i: number): string {
  const c = cluesFor(st.level)[i];
  if (!c) return '';
  return BLANK.test(c.clue) ? c.clue.replace(BLANK, st.prizeSpot.trim() ? `${st.prizeSpot.trim()}!` : '______') : c.clue;
}

/** Where the card after this one is hidden. For the last card: the gift's spot. */
export function answerFor(st: HuntState, i: number): string {
  const list = cluesFor(st.level);
  if (i >= list.length - 1) return st.prizeSpot.trim();
  return list[i].answer;
}

/** Clues playable in this hunt (the demo stops early). */
export function playable(st: HuntState): number {
  const n = cluesFor(st.level).length;
  return st.demoLimit === null ? n : Math.min(n, st.demoLimit);
}

/** "Hide card 2 at the fridge" … then "Hide the gift at …". */
export function setupList(st: HuntState): { text: string; spot: string }[] {
  const list = cluesFor(st.level);
  return list.map((c, i) => i < list.length - 1
    ? { text: `Hide card ${i + 2} at`, spot: c.answer }
    : { text: 'Hide the gift at', spot: st.prizeSpot.trim() || 'a spot you choose (type it below)' });
}

const ARTICLE = /^(a pair of|the|an|a|your)\s+/i;
/** Level 1: first letter of the key word with blanks for the rest. Level 2: the answer. */
export function hintText(answer: string, level: 1 | 2): string {
  const a = answer.trim();
  if (!a) return 'Ask the grown-up who hid the gift!';
  if (level === 2) return `It’s ${a}.`;
  const word = a.replace(ARTICLE, '').replace(ARTICLE, '');
  const first = word[0]?.toUpperCase() ?? '';
  const rest = word.slice(1).replace(/[^\s]/g, '_').split('').join(' ');
  return `It starts with ${first}: ${first} ${rest}`.trim();
}

export function huntReducer(st: HuntState, a: HuntAction): HuntState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play' };
    case 'level':
      return { ...st, level: a.level, mode: 'setup', hidden: [], clue: 0, hint: 0, hints: 0, startedAt: null, endedAt: null };
    case 'pickLevel':
      return { ...st, mode: 'level' };
    case 'prize':
      return { ...st, prizeSpot: a.spot.slice(0, 60) };
    case 'hide': {
      const n = cluesFor(st.level).length;
      if (a.item < 0 || a.item >= n) return st;
      const hidden = Array.from({ length: n }, (_, i) => (i === a.item ? a.on : Boolean(st.hidden[i])));
      return { ...st, hidden };
    }
    case 'hunt':
      return { ...st, mode: 'hunt', clue: 0, hint: 0, hints: 0, startedAt: a.now, endedAt: null };
    case 'setup':
      return { ...st, mode: 'setup' };
    case 'hint':
      if (st.mode !== 'hunt' || st.hint >= 2) return st;
      return { ...st, hint: (st.hint + 1) as 1 | 2, hints: st.hints + 1 };
    case 'found': {
      if (st.mode !== 'hunt') return st;
      const next = st.clue + 1;
      const total = cluesFor(st.level).length;
      if (next >= total) return { ...st, foundId: st.foundId + 1, endedAt: a.now, phase: 'end', hint: 0 };
      if (next >= playable(st)) return { ...st, foundId: st.foundId + 1, mode: 'demo', hint: 0 };
      return { ...st, clue: next, hint: 0, foundId: st.foundId + 1 };
    }
    case 'back':
      return st.mode === 'hunt' && st.clue > 0 ? { ...st, clue: st.clue - 1, hint: 0 } : st;
    case 'finish':
      return { ...st, phase: 'end', endedAt: st.endedAt ?? a.now };
    case 'restart':
      return { ...initHunt({ demoLimit: st.demoLimit }), phase: 'play', level: st.level, prizeSpot: st.prizeSpot, mode: 'level' };
    case 'unlock':
      return st.mode === 'demo' ? { ...st, demoLimit: null, mode: 'hunt', clue: st.clue + 1, hint: 0 } : { ...st, demoLimit: null };
  }
}
