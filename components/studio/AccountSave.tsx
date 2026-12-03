'use client';
import { useState } from 'react';
import { accountsEnabled, loadFromAccount, saveToAccount, sendMagicLink, signOut, useAccount } from '@/lib/account';
import { loadStudio, saveStudio } from '@/lib/studio';

/** Magic-link sign-in, only to keep studio work across devices. */
export function AccountSave() {
  const { session, ready } = useAccount();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ ok: boolean; text: string }>) {
    setBusy(true);
    setMsg(null);
    setMsg(await fn());
    setBusy(false);
  }

  if (!accountsEnabled) {
    return <p className="studio-hint">Everything here is kept on this device automatically. Saving to an account isn’t switched on for this site yet.</p>;
  }
  if (!ready) return <p className="studio-hint">Checking your sign-in…</p>;

  return (
    <div className="account">
      {session ? (
        <>
          <p className="studio-hint">Signed in as <b>{session.user.email}</b>. Save here, then load it on any device.</p>
          <div className="cert-actions">
            <button className="big-btn sm pine" disabled={busy} onClick={() => run(async () => {
              const err = await saveToAccount(loadStudio());
              return err ? { ok: false, text: err } : { ok: true, text: 'Saved to your account.' };
            })}>Save to my account</button>
            <button className="big-btn sm cream" disabled={busy} onClick={() => run(async () => {
              const s = await loadFromAccount();
              if (!s) return { ok: false, text: 'Nothing saved in your account yet. Save once, and it’ll be here.' };
              saveStudio(s);
              return { ok: true, text: 'Loaded your saved names and prompts onto this device.' };
            })}>Load my saved version</button>
            <button className="linkish" onClick={() => { void signOut(); setMsg(null); }}>Sign out</button>
          </div>
        </>
      ) : (
        <form className="field" onSubmit={(e) => { e.preventDefault(); void run(async () => {
          const err = await sendMagicLink(email.trim());
          return err ? { ok: false, text: err } : { ok: true, text: `Check ${email.trim()} for a sign-in link. Open it on this device.` };
        }); }}>
          <label htmlFor="acct-email">Email <small>We send a one-tap sign-in link. No password, no newsletter.</small></label>
          <div className="field-row">
            <input id="acct-email" type="email" inputMode="email" autoComplete="email" value={email} placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} />
            <button className="big-btn sm pine" type="submit" disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())}>Email me a link</button>
          </div>
        </form>
      )}
      {msg && <p className={msg.ok ? 'studio-ok' : 'field-error'} role="status">{msg.text}</p>}
    </div>
  );
}
