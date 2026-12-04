'use client';
// A guest's private dossier. Type-only imports: no story text is bundled here; it arrives from the TV.
import { useEffect, useRef, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import { Waiting } from './PlayerApp';
import { Character } from '../cast/Character';
import type { MMPrivate, MMView } from '@/lib/games/murderMystery';
import type { Round } from '@/lib/games/mysteryStory';
import { bell, CHIME, vibrate } from '@/lib/audio';
import type { SvgName } from '@/lib/svg.generated';
import '@/app/murder-mystery.css';

type Tab = 'me' | 'secret' | 'know' | 'clues';
const TABS: { id: Tab; label: string }[] = [
  { id: 'me', label: 'Me' }, { id: 'secret', label: 'My secret' }, { id: 'know', label: 'What I know' }, { id: 'clues', label: 'Clues' },
];

export default function MurderMysteryPhone({ view, me, send, priv }: PhoneProps<MMView, MMPrivate>) {
  const [tab, setTab] = useState<Tab>('me');
  const [hidden, setHidden] = useState(false);
  const c = priv?.character ?? null;
  const round = view.round;

  // A buzz when new clues land, so guests know to look.
  const lastRound = useRef<number | null>(null);
  useEffect(() => {
    if (!c) return;
    if (lastRound.current !== null && round > lastRound.current) { vibrate([80, 40, 80]); bell(CHIME.small); setTab('clues'); }
    lastRound.current = round;
  }, [round, c]);

  if (!priv) return <Waiting text="Finding your seat at the Silver Bell Lounge…" />;

  const wrap = (body: React.ReactNode) => <div className="mm-phone">{body}</div>;

  if (view.step === 'lobby') {
    return wrap(
      <div className="mm-pcard">
        <span className="mm-label">{view.title || 'Murder at the North Pole'}</span>
        <h2>Welcome, {me.name}.</h2>
        <p>Waiting for the host to cast the suspects…</p>
      </div>,
    );
  }

  const chip = c ? (
    <div className="mm-chip">
      <span className="av"><Character name={c.avatar} mood="still" /></span>
      <div><span className="mm-label">Tonight you are</span><b>{c.name}</b></div>
      <button className="mm-hide" aria-pressed={hidden} onClick={() => setHidden((h) => !h)}>{hidden ? 'Show' : 'Hide'}</button>
    </div>
  ) : (
    <div className="mm-chip"><div><span className="mm-label">Tonight you are</span><b>A witness</b></div></div>
  );

  // ---- accusation ----
  if (view.step === 'accuse') {
    return wrap(<>
      {chip}
      <div className="mm-pcard">
        <span className="mm-label">The accusation</span>
        <h2>Who did it?</h2>
        <p className="mm-small">Change your mind any time until the host closes the vote.</p>
        <ul className="mm-pick" role="radiogroup" aria-label="Suspects">
          {view.suspects.map((s) => (
            <li key={s.id}>
              <button role="radio" aria-checked={priv.myVote === s.id} className={priv.myVote === s.id ? 'on' : ''}
                onClick={() => { vibrate(30); send({ type: 'vote', suspect: s.id }); }}>
                <span className="av"><Character name={s.avatar as SvgName} mood="still" /></span>
                <span><b>{s.name}</b><small>{s.role}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>);
  }

  // ---- reveal ----
  if (view.step === 'reveal') {
    return wrap(<>
      {chip}
      <div className="mm-pcard">
        {priv.killer && priv.caught !== null ? (
          <><span className="mm-stamp" aria-hidden="true">{priv.caught ? 'Caught' : 'Free'}</span>
            <h2>{priv.caught ? 'Caught!' : 'You got away with it'}</h2>
            <p>{priv.caught ? 'The room saw right through you. Take a bow.' : 'Not a soul suspected you. Keep smiling.'}</p></>
        ) : <><h2>Eyes on the TV</h2><p>The truth is about to come out.</p></>}
      </div>
    </>);
  }

  // ---- awards ----
  if (view.step === 'awards') {
    const others = view.cast.filter((x) => x.character && x.player !== me.id);
    const picker = (kind: 'performance' | 'dressed', label: string) => (
      <div className="mm-pcard">
        <span className="mm-label">Vote</span>
        <h2>{label}</h2>
        <ul className="mm-pick" role="radiogroup" aria-label={label}>
          {others.map((o) => {
            const on = priv.myAwardVotes[kind] === o.player;
            return (
              <li key={o.player}>
                <button role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => { vibrate(30); send({ type: 'awardVote', kind, target: o.player }); }}>
                  <span className="av"><Character name={o.avatar as SvgName} mood="still" /></span>
                  <span><b>{o.name}</b><small>{o.charName}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
    return wrap(<>{chip}{picker('performance', 'Best Performance')}{picker('dressed', 'Best Dressed')}</>);
  }

  // ---- watcher ----
  if (!c) {
    return wrap(<>
      {chip}
      <div className="mm-pcard">
        <span className="mm-label">Christmas Eve, 1947</span>
        <h2>You’re a witness tonight</h2>
        <p>Every character is taken, so you get the best seat in the house. Listen in, ask questions, and vote when the host calls for the accusation. Spot the right suspect first and you win Sharpest Detective.</p>
      </div>
    </>);
  }

  // ---- dossier (cast, intro, rounds) ----
  const rounds = ([1, 2, 3] as Round[]).filter((r) => c.clues[r].length);
  const body = () => {
    if (hidden) return <p className="mm-hidden">Dossier hidden. Tap “Show” when nobody’s looking.</p>;
    switch (tab) {
      case 'me':
        return <>
          {priv.killer && (
            <div className="mm-killer" role="note">
              <span className="mm-stamp" aria-hidden="true">Guilty</span>
              <b>You are the killer. Nobody else knows. Lie well.</b>
            </div>
          )}
          <h2>{c.name}</h2>
          <p className="mm-role">{c.role}</p>
          <p className="mm-type">{c.bio}</p>
          <p className="mm-type"><b>Wear:</b> {c.costume}</p>
        </>;
      case 'secret':
        return <>
          <span className="mm-stamp" aria-hidden="true">Secret</span>
          <h2>My secret</h2>
          <p className="mm-type">{c.secret}</p>
          {c.hide.length > 0 && <><h3>What you must hide</h3><ul className="mm-list">{c.hide.map((h, i) => <li key={i} className="mm-type">{h}</li>)}</ul></>}
        </>;
      case 'know':
        return <>
          <h2>What I know</h2>
          {c.knows.length ? <ul className="mm-list">{c.knows.map((k, i) => <li key={i} className="mm-type">{k.text}</li>)}</ul> : <p>Nothing yet. Keep your ears open.</p>}
        </>;
      case 'clues':
        return <>
          <h2>Clues</h2>
          {rounds.length ? [...rounds].reverse().map((r) => (
            <section key={r} className="mm-clues">
              <h3>Round {r} {r === round && <span className="mm-new">New</span>}</h3>
              <ul className="mm-list">{c.clues[r].map((x, i) => <li key={i} className="mm-type">{x}</li>)}</ul>
            </section>
          )) : <p>Your first clues arrive when Round 1 starts.</p>}
        </>;
    }
  };

  return wrap(<>
    {chip}
    <nav className="mm-tabs" role="tablist" aria-label="Dossier">
      {TABS.map((t) => (
        <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
          {t.label}{t.id === 'clues' && round > 0 && <i className="mm-dot" aria-label="new clues" />}
        </button>
      ))}
    </nav>
    <div className={`mm-pcard ${hidden ? 'closed' : ''}`} role="tabpanel">{body()}</div>
    <p className="mm-small mm-onair">{view.step === 'cast' ? 'Read your dossier and get into character. The evening starts soon.' : view.step === 'intro' ? 'Listen to the TV. Then mingle.' : `Round ${round} of 3 · mingle, gossip, and keep your secret.`}</p>
  </>);
}
