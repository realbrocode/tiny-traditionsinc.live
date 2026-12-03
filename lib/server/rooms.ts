import 'server-only';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { supabaseServer } from './supabase';
import { makeRoomCode } from '../room/codes';

export interface RoomInfo { code: string; game: string; expiresAt: string }
export interface RoomPlayer { id: string; name: string; avatar: string }

const TTL_MS = 12 * 60 * 60 * 1000;

// ---- in-memory fallback (local dev / e2e only) ----
type MemRoom = { id: string; code: string; game: string; secret: string; state: unknown; expires: number; players: RoomPlayer[] };
const g = globalThis as unknown as { __ttRooms?: Map<string, MemRoom> };
const mem: Map<string, MemRoom> = (g.__ttRooms ??= new Map());

export function roomsAvailable(): boolean {
  return Boolean(supabaseServer()) || process.env.NODE_ENV !== 'production' || process.env.TT_LOCAL_ROOMS === '1';
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function createRoom(game: string): Promise<{ code: string; hostSecret: string; expiresAt: string }> {
  const hostSecret = randomBytes(24).toString('base64url');
  const db = supabaseServer();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = makeRoomCode();
    if (db) {
      // The function frees the code first if an old room with it has expired.
      const { data, error } = await db.rpc('tt_create_room', { p_code: code, p_game: game, p_secret: hostSecret });
      if (!error) return { code, hostSecret, expiresAt: data as string };
      if (error.code !== '23505') throw new Error(error.message); // not a duplicate code
    } else {
      const ex = mem.get(code);
      if (ex && ex.expires > Date.now()) continue;
      const expires = Date.now() + TTL_MS;
      mem.set(code, { id: randomUUID(), code, game, secret: hostSecret, state: {}, expires, players: [] });
      return { code, hostSecret, expiresAt: new Date(expires).toISOString() };
    }
  }
  throw new Error('Could not find a free room code');
}

export async function getRoom(code: string): Promise<RoomInfo | null> {
  const db = supabaseServer();
  if (db) {
    const { data } = await db.rpc('tt_get_room', { p_code: code }).maybeSingle<{ code: string; game_slug: string; expires_at: string }>();
    return data ? { code: data.code, game: data.game_slug, expiresAt: data.expires_at } : null;
  }
  const r = mem.get(code);
  return r && r.expires > Date.now() ? { code: r.code, game: r.game, expiresAt: new Date(r.expires).toISOString() } : null;
}

export async function getState(code: string, secret: string): Promise<unknown | null> {
  const db = supabaseServer();
  if (db) {
    const { data, error } = await db.rpc('tt_get_state', { p_code: code, p_secret: secret });
    return error ? null : (data ?? null);
  }
  const r = mem.get(code);
  return r && r.expires > Date.now() && sameSecret(r.secret, secret) ? r.state : null;
}

/** `sync` (Secret Mission only): leaderboard and dealt missions, mirrored into players/assignments. */
export async function putState(code: string, secret: string, state: unknown, sync: unknown = null): Promise<boolean> {
  const db = supabaseServer();
  if (db) {
    const { data, error } = await db.rpc('tt_put_state', { p_code: code, p_secret: secret, p_state: state, p_sync: sync });
    return !error && data === true;
  }
  const r = mem.get(code);
  if (!r || !sameSecret(r.secret, secret)) return false;
  r.state = state;
  return true;
}

/** Join, or rejoin with the same (case-insensitive) name. */
export async function joinPlayer(code: string, name: string, avatar: string): Promise<RoomPlayer | null> {
  const db = supabaseServer();
  if (db) {
    const { data, error } = await db.rpc('tt_join_player', { p_code: code, p_name: name, p_avatar: avatar }).maybeSingle<RoomPlayer>();
    if (error) throw new Error(error.message);
    return data ?? null;
  }
  const r = mem.get(code);
  if (!r || r.expires <= Date.now()) return null;
  const ex = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (ex) { ex.avatar = avatar; return { ...ex }; }
  if (r.players.length >= 30) return null;
  const p = { id: randomUUID(), name, avatar };
  r.players.push(p);
  return { ...p };
}

/** Deletes expired rooms (players and events cascade). */
export async function cleanupExpired(): Promise<number> {
  const db = supabaseServer();
  if (db) {
    const { data } = await db.rpc('delete_expired_rooms');
    return (data as number) ?? 0;
  }
  let n = 0;
  for (const [k, r] of mem) if (r.expires <= Date.now()) { mem.delete(k); n++; }
  return n;
}
