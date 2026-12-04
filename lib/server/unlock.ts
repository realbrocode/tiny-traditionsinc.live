import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { supabaseServer } from './supabase';
import { inBox, isGameSlug, type GameSlug } from '../games/registry';

/** The codes printed in the PDFs. Mirrored in supabase/seed.sql; the DB wins when configured. */
const FALLBACK_CODES: Record<string, GameSlug | '*'> = {
  'ROLL-7Q4K': 'roll-and-swap',
  'BNGO-3M8T': 'bingo',
  'TRIV-9K2D': 'trivia',
  'CHAR-5W7P': 'charades',
  'MOST-2H6R': 'most-likely-to',
  'THAT-8N4C': 'this-or-that',
  'FIVE-4J9X': 'three-in-five',
  'MINU-6B3V': 'minute-challenges',
  'LEFT-1Z5Q': 'left-right',
  'HUNT-7F2L': 'treasure-hunt',
  'MISS-4R8N': 'secret-mission',
  'NOIR-5X2K': 'murder-mystery',
  'PBOX-2026': '*',
};

export const UNLOCK_COOKIE = 'tt_unlock';
export const UNLOCK_MAX_AGE = 60 * 60 * 24 * 400; // ~13 months, the browser maximum

export function normalizeCode(raw: string): string {
  const c = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** Returns the game slug the code unlocks, '*' for everything, or null if invalid. */
export async function lookupCode(raw: string): Promise<GameSlug | '*' | null> {
  const code = normalizeCode(raw);
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return null;
  const db = supabaseServer();
  if (db) {
    const { data, error } = await db.rpc('tt_lookup_code', { p_code: code });
    if (!error) {
      const slug = data as string | null;
      if (!slug) return null;
      return slug === '*' ? '*' : isGameSlug(slug) ? slug : null;
    }
    console.error('unlock lookup failed, using built-in codes', error.message);
  }
  return FALLBACK_CODES[code] ?? null;
}

function secret(): string {
  const s = process.env.UNLOCK_SECRET;
  if (!s && process.env.NODE_ENV === 'production') console.warn('UNLOCK_SECRET is not set; using a default.');
  return s || 'tiny-traditions-dev-secret';
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

/** Token format: "<slug,slug,...>.<hmac>". Readable by the client, forgeable by nobody. */
export function makeToken(unlocks: Iterable<string>): string {
  const payload = [...new Set(unlocks)].sort().join(',');
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined | null): Set<GameSlug | '*'> {
  const out = new Set<GameSlug | '*'>();
  if (!token) return out;
  const dot = token.lastIndexOf('.');
  if (dot < 0) return out;
  const payload = token.slice(0, dot);
  const mac = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(sign(payload));
  if (mac.length !== want.length || !timingSafeEqual(mac, want)) return out;
  for (const s of payload.split(',')) if (s === '*' || isGameSlug(s)) out.add(s);
  return out;
}

export function isUnlocked(set: Set<GameSlug | '*'>, slug: GameSlug): boolean {
  return set.has(slug) || (set.has('*') && inBox(slug));
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: UNLOCK_MAX_AGE,
};
