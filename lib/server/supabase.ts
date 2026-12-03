import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let db: SupabaseClient | null | undefined;

/**
 * Server client for the API routes. Everything goes through the `tt_*` database functions
 * (supabase/migrations/20261203000000_rpc_and_secret_mission.sql), which check their own inputs,
 * so the public anon key is enough. A service-role key is used instead when one is set.
 * Returns null when Supabase isn't configured (local dev).
 */
export function supabaseServer(): SupabaseClient | null {
  if (db !== undefined) return db;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  db = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return db;
}
