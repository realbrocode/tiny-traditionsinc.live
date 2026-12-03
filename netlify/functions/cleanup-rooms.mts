// Scheduled hourly (see netlify.toml): deletes expired rooms. Players and events cascade.
import { createClient } from '@supabase/supabase-js';

export default async function cleanupRooms(): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response('Supabase not configured; nothing to clean', { status: 200 });
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('delete_expired_rooms');
  if (error) {
    console.error('cleanup-rooms failed:', error.message);
    return new Response(error.message, { status: 500 });
  }
  console.log(`cleanup-rooms: deleted ${data} expired room(s)`);
  return new Response(`deleted ${data}`, { status: 200 });
}
