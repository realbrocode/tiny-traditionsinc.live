import 'server-only';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from './supabase';
import { makeRoomCode } from '../room/codes';

export interface RoomInfo { code: string; game: string; expiresAt: string }
export interface RoomPlayer { id: string; name: string; avatar: string }

const TTL_MS = 12 * 60 * 60 * 1000;

// ---- in-memory fallback (local dev / e2e only) ----
type MemRoom = { id: string; code: string; game: string; secret: string; state: unknown; expires: number; players: RoomPlayer[] };
const g = globalThis as unknown as { __ttRooms?: Map<string, MemRoom> };
const mem: Map<string, MemRoom> = (g.__ttRooms ??= new Map());

export function roomsAvailable(): boolean {
  return Boolean(supabaseAdmin()) || process.env.NODE_ENV !== 'production' || process.env.TT_LOCAL_ROOMS === '1';
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function createRoom(game: string): Promise<{ code: string; hostSecret: string; expiresAt: string }> {
  const hostSecret = randomBytes(24).toString('base64url');
  const db = supabaseAdmin();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = makeRoomCode();
    if (db) {
      // Free the code if an old room with it has expired.
      await db.from('rooms').delete().eq('code', code).lt('expires_at', new Date().toISOString());
      const { data, error } = await db.from('rooms').insert({ code, game_slug: game, host_secret: hostSecret }).select('expires_at').single();
      if (!error) return { code, hostSecret, expiresAt: data.expires_at };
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
  const db = supabaseAdmin();
  if (db) {
    const { data } = await db.from('rooms').select('code, game_slug, expires_at').eq('code', code).gt('expires_at', new Date().toISOString()).maybeSingle();
    return data ? { code: data.code, game: data.game_slug, expiresAt: data.expires_at } : null;
  }
  const r = mem.get(code);
  return r && r.expires > Date.now() ? { code: r.code, game: r.game, expiresAt: new Date(r.expires).toISOString() } : null;
}

export async function getState(code: string, secret: string): Promise<unknown | null> {
  const db = supabaseAdmin();
  if (db) {
    const { data } = await db.from('rooms').select('state, host_secret').eq('code', code).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!data || !sameSecret(data.host_secret, secret)) return null;
    return data.state;
  }
  const r = mem.get(code);
  return r && r.expires > Date.now() && sameSecret(r.secret, secret) ? r.state : null;
}

export async function putState(code: string, secret: string, state: unknown): Promise<boolean> {
  const db = supabaseAdmin();
  if (db) {
    const { data } = await db.from('rooms').select('host_secret').eq('code', code).maybeSingle();
    if (!data || !sameSecret(data.host_secret, secret)) return false;
    const { error } = await db.from('rooms').update({ state }).eq('code', code);
    return !error;
  }
  const r = mem.get(code);
  if (!r || !sameSecret(r.secret, secret)) return false;
  r.state = state;
  return true;
}

/** Join, or rejoin with the same (case-insensitive) name. */
export async function joinPlayer(code: string, name: string, avatar: string): Promise<RoomPlayer | null> {
  const db = supabaseAdmin();
  if (db) {
    const { data: room } = await db.from('rooms').select('id').eq('code', code).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!room) return null;
    const { data: existing } = await db.from('players').select('id, name, avatar').eq('room_id', room.id).ilike('name', name.replace(/[%_\\]/g, (m) => '\\' + m)).maybeSingle();
    if (existing) {
      if (existing.avatar !== avatar) await db.from('players').update({ avatar }).eq('id', existing.id);
      return { id: existing.id, name: existing.name, avatar };
    }
    const { count } = await db.from('players').select('id', { count: 'exact', head: true }).eq('room_id', room.id);
    if ((count ?? 0) >= 30) return null;
    const { data, error } = await db.from('players').insert({ room_id: room.id, name, avatar }).select('id, name, avatar').single();
    if (error) throw new Error(error.message);
    return data;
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
  const db = supabaseAdmin();
  if (db) {
    const { count } = await db.from('rooms').delete({ count: 'exact' }).lt('expires_at', new Date().toISOString());
    return count ?? 0;
  }
  let n = 0;
  for (const [k, r] of mem) if (r.expires <= Date.now()) { mem.delete(k); n++; }
  return n;
}
