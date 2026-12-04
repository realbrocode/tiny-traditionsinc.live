'use client';
import { useState } from 'react';
import type { GameMeta } from '@/lib/games/registry';
import { bell, CHIME } from '@/lib/audio';
import { confetti } from '@/lib/fx';

export function UnlockForm({ game, onRedeem, onDone }: {
  game: GameMeta;
  onRedeem: (code: string) => Promise<{ ok: boolean; error?: string; forThisGame?: boolean }>;
  onDone: () => void;
}) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="unlock-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!code.trim()) { setErr('Type the code from your PDF first.'); return; }
      setBusy(true);
      const r = await onRedeem(code);
      setBusy(false);
      if (!r.ok) { setErr(r.error ?? 'That code didn’t work.'); return; }
      if (!r.forThisGame) {
        setErr(game.premium
          ? `That code works, but ${game.title} is sold separately and isn’t part of the Party Box. Use the code from its own PDF.`
          : `That code works, but for a different game. Open that game from the shelf to play it in full.`);
        return;
      }
      bell(CHIME.end); confetti(140); onDone();
    }}>
      <div className="field">
        <label htmlFor="unlock-code">Unlock code</label>
        <input id="unlock-code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(null); }}
          placeholder="ABCD-1234" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12}
          aria-invalid={!!err} aria-describedby={err ? 'unlock-err' : undefined} />
        {err && <span className="err" id="unlock-err" role="alert">{err}</span>}
      </div>
      <button className="big-btn sm" type="submit" disabled={busy}>{busy ? 'Checking…' : `Unlock ${game.title}`}</button>
    </form>
  );
}
