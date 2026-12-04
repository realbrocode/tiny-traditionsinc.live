'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { confetti } from '@/lib/fx';
import { GAME_BY_SLUG } from '@/lib/games/registry';

/** Banner for /?code=invalid (a QR code that didn't validate) and /?unlocked=all (the Party Box). */
export function UnlockNotice({ kind }: { kind: 'invalid' | 'all' }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (kind === 'all') confetti(200); }, [kind]);

  if (kind === 'all') {
    return (
      <div className="notice yes" role="status">
        <b>Party Box unlocked!</b> Every Party Box game below is yours, in full, on this device. Pick one and press play. (Murder at the North Pole is sold separately.)
      </div>
    );
  }

  return (
    <div className="notice" role="alert">
      <p><b>That code didn’t work.</b> It may have been mistyped in the link. Type the code printed on your PDF instead:</p>
      <form className="notice-form" onSubmit={async (e) => {
        e.preventDefault();
        if (!code.trim()) { setErr('Type the code from your PDF first.'); return; }
        setBusy(true);
        try {
          const r = await fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
          const d = await r.json();
          if (!d.ok) { setErr(d.error ?? 'That code didn’t work either. Check it against your PDF.'); return; }
          try { if (d.token) localStorage.setItem('tt:unlock', d.token); } catch { /* ignore */ }
          router.push(d.added === '*' || !GAME_BY_SLUG[d.added] ? '/?unlocked=all' : `/play/${d.added}?unlocked=1`);
        } catch {
          setErr('We couldn’t reach the server. Check your connection and try again.');
        } finally { setBusy(false); }
      }}>
        <label className="sr-only" htmlFor="notice-code">Unlock code</label>
        <input id="notice-code" value={code} placeholder="ABCD-1234" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12}
          aria-invalid={!!err} aria-describedby={err ? 'notice-err' : undefined}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(null); }} />
        <button className="big-btn sm" type="submit" disabled={busy}>Unlock</button>
      </form>
      {err && <p id="notice-err" className="notice-err">{err}</p>}
    </div>
  );
}
