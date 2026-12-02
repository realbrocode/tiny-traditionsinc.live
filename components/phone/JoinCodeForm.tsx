'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { normalizeRoomCode } from '@/lib/room/codes';
import { Character } from '../cast/Character';
import { Logo } from '../ui/Logo';

export function JoinCodeForm() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="phone">
      <Logo />
      <div className="tt-card peek phone-card">
        <div className="peeker"><Character name="snowman" mood="hop" /></div>
        <h1 className="phone-title">Join the party</h1>
        <p className="phone-sub">Type the 4-letter code on the TV.</p>
        <form onSubmit={(e) => {
          e.preventDefault();
          const c = normalizeRoomCode(code);
          if (!c) { setErr('Room codes are 4 letters, like KQPD.'); return; }
          router.push(`/join/${c}`);
        }}>
          <div className="field">
            <label htmlFor="room-code">Room code</label>
            <input id="room-code" className="code-input" value={code} maxLength={4} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
              onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '')); setErr(null); }}
              aria-invalid={!!err} aria-describedby={err ? 'code-err' : undefined} inputMode="text" />
            {err && <span className="err" id="code-err" role="alert">{err}</span>}
          </div>
          <button className="big-btn wide" type="submit">Join</button>
        </form>
      </div>
    </div>
  );
}
