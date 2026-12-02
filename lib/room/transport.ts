'use client';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

export type Msg = { t: string } & Record<string, unknown>;
export type Meta = { key: string; role: 'host' | 'player'; id?: string };

export interface Transport {
  kind: 'supabase' | 'local';
  send(msg: Msg): void;
  onMessage(cb: (m: Msg) => void): () => void;
  onPresence(cb: (metas: Meta[]) => void): () => void;
  onStatus(cb: (ok: boolean) => void): () => void;
  close(): void;
}

const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPA_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const REALTIME_CONFIGURED = Boolean(SUPA_URL && SUPA_KEY);

let client: SupabaseClient | null = null;
function supa() {
  if (!client) client = createClient(SUPA_URL!, SUPA_KEY!, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 } } });
  return client;
}

/** One broadcast channel per room ("room:ABCD"), presence for who's connected. */
export function connect(code: string, me: Meta): Transport {
  return REALTIME_CONFIGURED ? supabaseTransport(code, me) : localTransport(code, me);
}

function emitter<T>() {
  const s = new Set<(v: T) => void>();
  return { on: (f: (v: T) => void) => { s.add(f); return () => { s.delete(f); }; }, emit: (v: T) => s.forEach((f) => f(v)) };
}

function supabaseTransport(code: string, me: Meta): Transport {
  const msgs = emitter<Msg>(), pres = emitter<Meta[]>(), status = emitter<boolean>();
  const ch: RealtimeChannel = supa().channel(`room:${code}`, { config: { broadcast: { self: false, ack: false }, presence: { key: me.key } } });
  ch.on('broadcast', { event: 'msg' }, ({ payload }) => msgs.emit(payload as Msg));
  ch.on('presence', { event: 'sync' }, () => {
    const state = ch.presenceState<Meta>();
    pres.emit(Object.values(state).map((arr) => arr[0]).filter(Boolean));
  });
  const queue: Msg[] = [];
  let ready = false;
  ch.subscribe(async (s) => {
    if (s === 'SUBSCRIBED') {
      ready = true; status.emit(true);
      await ch.track(me);
      while (queue.length) void ch.send({ type: 'broadcast', event: 'msg', payload: queue.shift() });
    } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
      ready = false; status.emit(false);
    }
  });
  return {
    kind: 'supabase',
    send: (m) => { if (ready) void ch.send({ type: 'broadcast', event: 'msg', payload: m }); else queue.push(m); },
    onMessage: msgs.on, onPresence: pres.on, onStatus: status.on,
    close: () => { void ch.untrack(); void supa().removeChannel(ch); },
  };
}

/**
 * Same-browser fallback (BroadcastChannel) for local development and e2e tests,
 * when Supabase isn't configured. Presence is a simple heartbeat.
 */
function localTransport(code: string, me: Meta): Transport {
  const msgs = emitter<Msg>(), pres = emitter<Meta[]>(), status = emitter<boolean>();
  const bc = new BroadcastChannel(`tt-room-${code}`);
  let closed = false;
  const post = (m: unknown) => { if (!closed) bc.postMessage(m); };
  const seen = new Map<string, { meta: Meta; at: number }>();
  seen.set(me.key, { meta: me, at: Date.now() });
  let last = '';
  const publish = () => {
    const now = Date.now();
    for (const [k, v] of seen) if (k !== me.key && now - v.at > 6000) seen.delete(k);
    const list = [...seen.values()].map((v) => v.meta);
    const sig = list.map((m) => m.key).sort().join('|');
    if (sig !== last) { last = sig; pres.emit(list); }
  };
  bc.onmessage = (e) => {
    const m = e.data as Msg;
    if (m.t === '__hb') { seen.set((m.meta as Meta).key, { meta: m.meta as Meta, at: Date.now() }); publish(); return; }
    if (m.t === '__bye') { seen.delete(m.key as string); publish(); return; }
    msgs.emit(m);
  };
  const hb = () => post({ t: '__hb', meta: me });
  hb();
  const timer = setInterval(() => { hb(); publish(); }, 2000);
  setTimeout(() => { status.emit(true); publish(); }, 0);
  return {
    kind: 'local',
    send: (m) => post(m),
    onMessage: msgs.on, onPresence: pres.on, onStatus: status.on,
    close: () => { if (closed) return; post({ t: '__bye', key: me.key }); closed = true; clearInterval(timer); bc.close(); },
  };
}
