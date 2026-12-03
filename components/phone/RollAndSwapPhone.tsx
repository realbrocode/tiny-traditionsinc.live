'use client';
import { useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import type { RSPhoneView } from '@/lib/games/rollAndSwapPhone';
import { Character } from '../cast/Character';
import { vibrate } from '@/lib/audio';
import type { SvgName } from '@/lib/svg.generated';
import { SVG } from '@/lib/svg.generated';

export default function RollAndSwapPhone({ view, me, send }: PhoneProps<RSPhoneView>) {
  const [picking, setPicking] = useState<number | null>(null);
  const myTurn = view.turnId === me.id;
  const turnName = view.players.find((p) => p.id === view.turnId)?.name;

  if (view.phase === 'intro') return <Big who="santa" title="Get ready!" text="The host is about to start. Find a seat in the circle." />;
  if (view.phase === 'end') {
    const mine = view.gifts?.filter((g) => g.holder === me.id).map((g) => `#${g.id}`) ?? [];
    return <Big who="snowman" title="Unwrap your gifts!" text={mine.length ? `You’re holding gift ${mine.join(' and ')}. It’s yours to keep!` : 'Whatever is in your hands is yours to keep. Merry Christmas!'} />;
  }

  return (
    <div className="rsp">
      <div className="rsp-round">Round {view.round + 1} · {view.roundName}</div>
      {myTurn ? (
        <div className="rsp-turn">
          <p className="rsp-your">Your turn!</p>
          <button className="big-btn roll-xl" disabled={view.rolling || view.locked}
            onClick={() => { vibrate(30); send({ type: 'roll' }); }}>
            {view.rolling ? 'Rolling…' : 'ROLL!'}
          </button>
          {view.locked && <p className="phone-sub light">The free demo is over. The host can unlock the full game.</p>}
        </div>
      ) : (
        <p className="rsp-wait">{turnName ? <><b>{turnName}</b> is rolling…</> : 'Watch the TV'}</p>
      )}

      {view.card && (
        <div className={`tt-card rsp-card ${view.card.wild ? 'butter' : ''}`}>
          {view.face && <span className="rsp-face">{view.face}</span>}
          <h2>{view.card.title}</h2>
          <p>{view.card.text}</p>
        </div>
      )}

      {view.gifts && view.gifts.length > 0 && (
        <section className="rsp-gifts" aria-label="Gift tracker">
          <h3>Gift tracker</h3>
          <p className="phone-sub light">{myTurn ? 'Took, stole or swapped? Tap the gift, then who has it now.' : 'Tap a gift to update who holds it.'}</p>
          <div className="gift-grid">
            {view.gifts.map((g) => {
              const holder = view.players.find((p) => p.id === g.holder);
              return (
                <button key={g.id} className={`gift-btn ${g.holder === me.id ? 'mine' : ''} ${picking === g.id ? 'on' : ''}`} onClick={() => setPicking(picking === g.id ? null : g.id)}>
                  <svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: SVG.gift }} />
                  <b>#{g.id}</b>
                  <small>{holder ? holder.name : 'Pile'}</small>
                </button>
              );
            })}
          </div>
          {picking !== null && (
            <div className="holder-pick" role="group" aria-label={`Who has gift ${picking} now?`}>
              <p>Who has gift #{picking} now?</p>
              <div className="holder-list">
                {view.players.map((p) => (
                  <button key={p.id} onClick={() => { send({ type: 'moveGift', giftId: picking, to: p.id }); vibrate(20); setPicking(null); }}>
                    <span className="av"><Character name={p.avatar as SvgName} mood="still" /></span>{p.id === me.id ? 'Me' : p.name}
                  </button>
                ))}
                <button onClick={() => { send({ type: 'moveGift', giftId: picking, to: null }); setPicking(null); }}>
                  <span className="av"><Character name="gift" mood="still" /></span>Back to pile
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function Big({ who, title, text }: { who: SvgName; title: string; text: string }) {
  return (
    <div className="tt-card peek phone-card">
      <div className="peeker"><Character name={who} mood="hop" /></div>
      <h1 className="phone-title">{title}</h1>
      <p className="phone-sub">{text}</p>
    </div>
  );
}
