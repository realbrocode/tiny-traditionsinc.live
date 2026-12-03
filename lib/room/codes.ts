// Room codes: 4 letters, no I or O (and no digits, so no 0/1 confusion).
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function makeRoomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += ROOM_ALPHABET[Math.floor(rand() * ROOM_ALPHABET.length)];
  return s;
}

export function normalizeRoomCode(raw: string): string | null {
  const c = raw.trim().toUpperCase().replace(/[^A-Z]/g, '').replace(/0/g, 'O');
  if (c.length !== 4) return null;
  for (const ch of c) if (!ROOM_ALPHABET.includes(ch)) return null;
  return c;
}

/** First names only, trimmed and tidy. */
export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}
