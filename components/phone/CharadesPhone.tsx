'use client';
import { useEffect, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { CharadesView } from '../games/CharadesHost';
import { Big } from './RollAndSwapPhone';
import { vibrate, ding } from '@/lib/audio';

export default function CharadesPhone({ view, me, send, direct }: PhoneProps<CharadesView>) {
  const [secret, setSecret] = useState<{ text: string; points: number } | null>(null);
  useEffect(() => {
    if (direct?.kind === 'prompt' && typeof direct.text === 'string') {
      setSecret((s) => {
        if (s?.text !== direct.text) vibrate(40);
        return { text: direct.text as string, points: Number(direct.points) || 1 };
      });
    }
  }, [direct]);
  useEffect(() => { if (view.step !== 'act') setSecret(null); }, [view.step]);

  const isActor = view.actorId === me.id;
  if (view.phase === 'intro') return <Big who="elf" title="Warm up those arms!" text="When it’s your turn to act, the secret prompt shows here. No talking!" />;
  if (view.phase === 'end') return <Big who="elf" title="Take a bow!" text="Thanks for playing Charades. Merry Christmas!" />;
  if (view.step === 'demo') return <Big who="elf" title="Demo over" text="The host can unlock all the prompts with the code in the PDF." />;
  if (view.step === 'result') return <Big who="elf" title="Time!" text={`${view.team} got ${view.got} (+${view.points} points).`} />;
  if (view.step === 'pick') return isActor
    ? <Big who="elf" title="You’re up!" text={`You’re acting for ${view.team}. The host is picking the level. Keep this screen hidden!`} />
    : <Big who="snowman" title="Get ready to guess" text={`${view.team} is up next.`} />;

  if (!isActor) return <Big who="snowman" title="Guess!" text="Shout out your guesses. Watch the actor!" />;
  return (
    <div className="chp">
      <span className="rsp-round">{view.level} · {secret?.points ?? 1} pt{(secret?.points ?? 1) > 1 ? 's' : ''} · keep it secret</span>
      <div className="tt-card chp-card">{secret ? <h2>{secret.text}</h2> : <p className="phone-sub">Getting your prompt…</p>}</div>
      <div className="chp-btns">
        <button className="big-btn cream" onClick={() => { vibrate(20); send({ type: 'skip' }); }}>Skip</button>
        <button className="big-btn pine" onClick={() => { vibrate([40, 30, 40]); ding(); send({ type: 'got' }); }}>Got it!</button>
      </div>
      <p className="phone-sub light">{view.got} got so far. Act it out, no words!</p>
    </div>
  );
}
