// Left Right: a karaoke-style read-along. Every LEFT or RIGHT means "pass your gift that way".
import { LEFT_RIGHT_STORY } from '../content';

export interface Word { text: string; dir: 'left' | 'right' | null }

/** Split the story into sentences of words; LEFT/RIGHT (in capitals) are the pass cues. */
export function tokenize(story: string = LEFT_RIGHT_STORY): Word[][] {
  // A sentence ends at . ! or ? (plus any closing quote) when the next word starts a new sentence,
  // so dialogue like “Who LEFT it?” she asked stays together.
  const sentences = story.trim().split(/(?<=[.!?]["”’]?)\s+(?=[A-Z“"])/);
  return sentences.map((s) => s.trim().split(/\s+/).filter(Boolean).map((text) => {
    const m = /\b(LEFT|RIGHT)\b/.exec(text);
    return { text, dir: m ? (m[1] === 'LEFT' ? 'left' : 'right') : null };
  }));
}

export const SENTENCES = tokenize();
export const TOTAL_WORDS = SENTENCES.reduce((n, s) => n + s.length, 0);

export interface LRState {
  phase: 'intro' | 'play' | 'end';
  sentence: number;
  word: number;            // words revealed in the current sentence (0..len)
  playing: boolean;
  wpm: number;             // reading speed
  passes: number;          // LEFT/RIGHT cues so far
  lastDir: { dir: 'left' | 'right'; id: number } | null;
  demoLimit: number | null; // sentences
}

export type LRAction =
  | { type: 'start' }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'step' }             // reveal the next word
  | { type: 'sentence'; dir: 1 | -1 }
  | { type: 'wpm'; wpm: number }
  | { type: 'finish' }
  | { type: 'restart' }
  | { type: 'unlock' };

export function initLR(opts: { demoLimit?: number | null } = {}): LRState {
  return { phase: 'intro', sentence: 0, word: 0, playing: false, wpm: 110, passes: 0, lastDir: null, demoLimit: opts.demoLimit ?? null };
}

export function demoOver(st: LRState): boolean {
  return st.demoLimit !== null && st.sentence >= st.demoLimit;
}

function passesBefore(sentence: number): number {
  return SENTENCES.slice(0, sentence).flat().filter((w) => w.dir).length;
}

export function lrReducer(st: LRState, a: LRAction): LRState {
  switch (a.type) {
    case 'start':
      return { ...st, phase: 'play', playing: true };

    case 'play':
      return demoOver(st) || st.phase !== 'play' ? st : { ...st, playing: true };

    case 'pause':
      return { ...st, playing: false };

    case 'step': {
      if (st.phase !== 'play' || demoOver(st)) return { ...st, playing: false };
      const words = SENTENCES[st.sentence];
      if (st.word < words.length) {
        const w = words[st.word];
        return {
          ...st, word: st.word + 1,
          passes: st.passes + (w.dir ? 1 : 0),
          lastDir: w.dir ? { dir: w.dir, id: (st.lastDir?.id ?? 0) + 1 } : st.lastDir,
        };
      }
      // Sentence done: move on (or finish the story).
      if (st.sentence + 1 >= SENTENCES.length) return { ...st, phase: 'end', playing: false };
      const next = { ...st, sentence: st.sentence + 1, word: 0 };
      return demoOver(next) ? { ...next, playing: false } : next;
    }

    case 'sentence': {
      const s = Math.max(0, Math.min(SENTENCES.length - 1, st.sentence + a.dir));
      if (st.demoLimit !== null && s >= st.demoLimit) return st;
      return { ...st, sentence: s, word: 0, passes: passesBefore(s) };
    }

    case 'wpm':
      return { ...st, wpm: Math.max(60, Math.min(200, Math.round(a.wpm / 10) * 10)) };

    case 'finish':
      return { ...st, phase: 'end', playing: false };

    case 'restart':
      return { ...initLR({ demoLimit: st.demoLimit }), phase: 'play', wpm: st.wpm };

    case 'unlock':
      return { ...st, demoLimit: null };
  }
}

/** How long to show a word, in ms: slower on cue words and at punctuation. */
export function wordDelay(w: Word, wpm: number): number {
  const base = 60000 / wpm;
  if (w.dir) return base * 2.2;
  if (/[.!?]["”’]?$/.test(w.text)) return base * 1.8;
  if (/[,;:]$/.test(w.text)) return base * 1.3;
  return base;
}
