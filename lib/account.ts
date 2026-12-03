'use client';
// Optional host accounts (magic link), used only to save studio content.
// Play never needs an account.
import { useEffect, useState } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { sanitizeStudio, type StudioData } from './studio';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TITLE = 'studio';

let client: SupabaseClient | null | undefined;
export function accountClient(): SupabaseClient | null {
  if (client === undefined) {
    client = URL_ && KEY
      ? createClient(URL_, KEY, { auth: { persistSession: true, storageKey: 'tt-account', flowType: 'pkce', detectSessionInUrl: true } })
      : null;
  }
  return client;
}

export const accountsEnabled = Boolean(URL_ && KEY);

export function useAccount(): { session: Session | null; ready: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const db = accountClient();
    if (!db) { setReady(true); return; }
    db.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, ready };
}

export async function sendMagicLink(email: string): Promise<string | null> {
  const db = accountClient();
  if (!db) return 'Accounts aren’t switched on for this site yet.';
  const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.href.split('#')[0] } });
  return error ? 'We couldn’t send the link just now. Check the address and try again in a minute.' : null;
}

export async function signOut() { await accountClient()?.auth.signOut(); }

async function myRow(db: SupabaseClient, owner: string) {
  const { data } = await db.from('custom_content').select('id, content, created_at').eq('owner', owner).eq('title', TITLE).order('created_at', { ascending: false }).limit(1);
  return data?.[0] as { id: string; content: unknown } | undefined;
}

export async function saveToAccount(studio: StudioData): Promise<string | null> {
  const db = accountClient();
  const { data: { user } } = (await db?.auth.getUser()) ?? { data: { user: null } };
  if (!db || !user) return 'Sign in first to save.';
  const row = await myRow(db, user.id);
  const { error } = row
    ? await db.from('custom_content').update({ content: studio }).eq('id', row.id)
    : await db.from('custom_content').insert({ owner: user.id, title: TITLE, content: studio });
  return error ? 'Saving didn’t work just now. Your work is still safe on this device; try again in a minute.' : null;
}

export async function loadFromAccount(): Promise<StudioData | null> {
  const db = accountClient();
  const { data: { user } } = (await db?.auth.getUser()) ?? { data: { user: null } };
  if (!db || !user) return null;
  const row = await myRow(db, user.id);
  return row ? sanitizeStudio(row.content) : null;
}
