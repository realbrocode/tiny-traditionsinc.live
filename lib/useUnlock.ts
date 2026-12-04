'use client';
import { useCallback, useEffect, useState } from 'react';
import { inBox, type GameSlug } from './games/registry';

const LS = 'tt:unlock';

/**
 * The server decides (signed cookie). We mirror the signed token into localStorage
 * so a cleared cookie can be restored without re-scanning the QR code.
 */
export function useUnlock(slug: GameSlug, serverUnlocked: boolean) {
  const [unlocked, setUnlocked] = useState(serverUnlocked);

  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(LS); } catch { /* ignore */ }
    if (serverUnlocked) {
      // Keep the mirror fresh.
      fetch('/api/unlock').then((r) => r.json()).then((d) => { if (d.token) try { localStorage.setItem(LS, d.token); } catch { /* ignore */ } }).catch(() => {});
      return;
    }
    if (!stored) return;
    fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json())
      .then((d) => { if (d.ok && ((d.unlocks.includes('*') && inBox(slug)) || d.unlocks.includes(slug))) setUnlocked(true); })
      .catch(() => {});
  }, [slug, serverUnlocked]);

  const redeem = useCallback(async (code: string): Promise<{ ok: boolean; error?: string; forThisGame?: boolean }> => {
    try {
      const r = await fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
      const d = await r.json();
      if (!d.ok) return { ok: false, error: d.error };
      if (d.token) try { localStorage.setItem(LS, d.token); } catch { /* ignore */ }
      const forThisGame = (d.unlocks.includes('*') && inBox(slug)) || d.unlocks.includes(slug);
      if (forThisGame) setUnlocked(true);
      return { ok: true, forThisGame };
    } catch {
      return { ok: false, error: 'We couldn’t reach the server. Check your connection and try again.' };
    }
  }, [slug]);

  return { unlocked, redeem };
}
