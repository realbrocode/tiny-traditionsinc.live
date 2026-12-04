'use client';
// The "make it yours" studio: family names and custom prompts, kept on this device.
// Signed-in hosts can also save a copy to their account (see components/studio/AccountSave).
import { useSyncExternalStore } from 'react';
import type { TriviaQuestion } from './content';
import type { GameSlug } from './games/registry';

export interface StudioData {
  v: 1;
  /** "The Parkers": optional, shown on certificates and printables. */
  family: string;
  names: string[];
  mlt: string[];
  tot: [string, string][];
  trivia: TriviaQuestion[];
  /** Play only the family's own items instead of mixing them with ours. */
  onlyMine: { mlt: boolean; tot: boolean; trivia: boolean };
}

export const STUDIO_KEY = 'tt:studio';
const EVENT = 'tt:studio';

export const LIMITS = { names: 30, name: 16, family: 32, prompt: 120, answer: 60, items: 60 } as const;

export function emptyStudio(): StudioData {
  return { v: 1, family: '', names: [], mlt: [], tot: [], trivia: [], onlyMine: { mlt: false, tot: false, trivia: false } };
}

const clean = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Most Likely To prompts are stored as the ending: "lose Grandpa's glasses". */
export function cleanMlt(s: string): string {
  return clean(s, LIMITS.prompt).replace(/^who(?:['’]s| is)?\s+most\s+likely\s+to\s*/i, '').replace(/[?.!\s]+$/, '');
}

export function cleanNames(names: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const n = clean(raw, LIMITS.name);
    if (!n || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    out.push(n);
    if (out.length >= LIMITS.names) break;
  }
  return out;
}

/** Accepts anything (localStorage, the database) and returns a valid studio. */
export function sanitizeStudio(raw: unknown): StudioData {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioData>;
  const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  const only = (s.onlyMine ?? {}) as Partial<StudioData['onlyMine']>;
  return {
    v: 1,
    family: clean(s.family, LIMITS.family),
    names: cleanNames(arr(s.names)),
    mlt: arr<string>(s.mlt).map(cleanMlt).filter(Boolean).slice(0, LIMITS.items),
    tot: arr<[string, string]>(s.tot)
      .map((p) => [clean(p?.[0], LIMITS.answer), clean(p?.[1], LIMITS.answer)] as [string, string])
      .filter(([a, b]) => a && b).slice(0, LIMITS.items),
    trivia: arr<TriviaQuestion>(s.trivia)
      .map((t) => ({ q: clean(t?.q, LIMITS.prompt), a: clean(t?.a, LIMITS.answer), wrong: [0, 1, 2].map((i) => clean(t?.wrong?.[i], LIMITS.answer)) as [string, string, string] }))
      .filter(triviaReady).slice(0, LIMITS.items),
    onlyMine: { mlt: Boolean(only.mlt), tot: Boolean(only.tot), trivia: Boolean(only.trivia) },
  };
}

/** A question needs the answer and three different wrong answers to play. */
export function triviaReady(t: TriviaQuestion): boolean {
  if (!t.q || !t.a || t.wrong.some((w) => !w)) return false;
  return new Set([t.a, ...t.wrong].map((x) => x.toLowerCase())).size === 4;
}

let cacheRaw: string | null | undefined;
let cache: StudioData = emptyStudio();
const SERVER = emptyStudio();

export function loadStudio(): StudioData {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STUDIO_KEY); } catch { /* private mode */ }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try { cache = raw ? sanitizeStudio(JSON.parse(raw)) : emptyStudio(); } catch { cache = emptyStudio(); }
  }
  return cache;
}

export function saveStudio(next: StudioData | ((s: StudioData) => StudioData)) {
  const value = typeof next === 'function' ? next(loadStudio()) : next;
  try { localStorage.setItem(STUDIO_KEY, JSON.stringify(value)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

/** The studio, live. Empty on the server and the first paint. */
export function useStudio(): StudioData {
  return useSyncExternalStore(subscribe, loadStudio, () => SERVER);
}

/** Game-ready snapshots of the studio (read once when a game starts). */
interface Snap<T> { custom: T[]; onlyMine: boolean; names: string[] }
export function studioFor(game: 'most-likely-to'): Snap<string>;
export function studioFor(game: 'this-or-that'): Snap<[string, string]>;
export function studioFor(game: 'trivia'): Snap<TriviaQuestion>;
export function studioFor(game: 'most-likely-to' | 'this-or-that' | 'trivia'): Snap<unknown> {
  const s = typeof window === 'undefined' ? SERVER : loadStudio();
  if (game === 'most-likely-to') return { custom: s.mlt, onlyMine: s.onlyMine.mlt, names: s.names };
  if (game === 'this-or-that') return { custom: s.tot, onlyMine: s.onlyMine.tot, names: s.names };
  return { custom: s.trivia, onlyMine: s.onlyMine.trivia, names: s.names };
}

/** Certificate titles for each game; the year is added when drawn. */
export const AWARDS: Record<GameSlug, string[]> = {
  'roll-and-swap': ['Best Gift Thief', 'Luckiest Roller', 'Most Generous Elf'],
  bingo: ['Bingo Champion', 'Fastest Dauber', 'So Close Award'],
  trivia: ['Trivia Champion', 'Christmas Know-It-All', 'Best Wild Guess'],
  charades: ['Charades Superstar', 'Best Actor', 'Best Guesser'],
  'most-likely-to': ['Most Likely To Party', 'Lovable Troublemaker', 'Most Innocent (Allegedly)'],
  'this-or-that': ['Most Decisive Elf', 'Bravest Opinion', 'Team Player'],
  'three-in-five': ['Speediest Thinker', 'Quick Draw Champion', 'Cool Under Pressure'],
  'minute-challenges': ['Champion of the Minute', 'Steadiest Hands', 'Best Effort'],
  'left-right': ['Best Gift Passer', 'Best Listener', 'Lucky Unwrapper'],
  'treasure-hunt': ['Top Treasure Hunter', 'Super Sleuth', 'Clue Cracker'],
  'secret-mission': ['Top Agent', 'Master of Disguise', 'Eagle Eye', 'Busted!'],
  'murder-mystery': ['Sharpest Detective', 'Best Performance', 'Best Dressed'],
};

/** Winners handed from a game's end screen to the certificate maker. */
export interface AwardHint { award: string; name: string }
const HINT_KEY = (g: GameSlug) => `tt:awards:${g}`;
export function setAwardHints(game: GameSlug, hints: AwardHint[]) {
  try { sessionStorage.setItem(HINT_KEY(game), JSON.stringify(hints.slice(0, 6))); } catch { /* ignore */ }
}
export function getAwardHints(game: GameSlug): AwardHint[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(HINT_KEY(game)) ?? '[]') as AwardHint[];
    return Array.isArray(raw) ? raw.map((h) => ({ award: clean(h.award, 40), name: clean(h.name, LIMITS.name) })).filter((h) => h.award && h.name) : [];
  } catch { return []; }
}
