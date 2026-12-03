'use client';
import { useEffect, useRef, useState } from 'react';
import type { PhoneProps } from './PlayerApp';
import { Waiting } from './PlayerApp';
import { Character } from '../cast/Character';
import type { SMPrivate, SMView } from '@/lib/games/secretMission';
import { bell, buzz, CHIME, vibrate } from '@/lib/audio';
import type { SvgName } from '@/lib/svg.generated';
import '@/app/secret-mission.css';

export default function SecretMissionPhone({ view, me, send, priv }: PhoneProps<SMView, SMPrivate>) {
  const [mode, setMode] = useState<'mission' | 'pick' | 'guess'>('mission');
  const [target, setTarget] = useState<string | null>(null);
  const [guess, setGuess] = useState('');
  const [hidden, setHidden] = useState(false);
  const [banner, setBanner] = useState<SMPrivate['last']>(null);
  const seen = useRef<number | undefined>(undefined);
  const missionN = priv?.mission?.n;

  // New result → banner + buzz. (Whatever was there when this phone connected is old news.)
  const hasPriv = Boolean(priv);
  useEffect(() => {
    if (!hasPriv) return;
    const l = priv?.last;
    if (seen.current === undefined) { seen.current = l?.id ?? 0; return; }
    if (!l || l.id === seen.current) return;
    seen.current = l.id;
    setBanner(l);
    if (l.good) bell(CHIME.big); else buzz();
    vibrate(l.good ? 60 : [120, 60, 120]);
    const t = setTimeout(() => setBanner(null), 4500);
    return () => clearTimeout(t);
  }, [priv?.last, hasPriv]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (priv?.incoming) vibrate([80, 40, 80, 40, 80]); }, [priv?.incoming?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setHidden(false); }, [missionN]);
  useEffect(() => { if (priv?.outgoing) { setMode('mission'); setTarget(null); setGuess(''); } }, [priv?.outgoing?.target]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!priv) return <Waiting text="Decoding your agent file…" />;
  const others = view.agents.filter((a) => a.id !== me.id);
  const targetAgent = others.find((a) => a.id === target);

  const header = (
    <div className="sm-agent-chip">
      <span className="sm-label">Your codename</span>
      <b>{priv.codename}</b>
      <span className="sm-score" aria-label={`${priv.score} points`}>{priv.score} pts</span>
    </div>
  );

  if (view.step === 'lobby') {
    return (
      <div className="sm-phone">
        {header}
        <div className="sm-dossier sm-pcard">
          <span className="sm-stamp red" aria-hidden="true">Top secret</span>
          <span className="sm-label">Top Secret Elf Agency</span>
          <h2>Welcome, {priv.codename}.</h2>
          <p>Your first mission arrives when the host starts. Keep your screen to yourself!</p>
        </div>
      </div>
    );
  }

  if (view.step === 'debrief' || view.phase === 'end') {
    return (
      <div className="sm-phone">
        {header}
        <div className="sm-dossier sm-pcard">
          <span className="sm-stamp gold" aria-hidden="true">Case closed</span>
          <h2>Missions over!</h2>
          <p>Eyes on the TV for the debrief. You finished with <b>{priv.score} points</b>.</p>
        </div>
      </div>
    );
  }

  if (view.step === 'demo') {
    return (
      <div className="sm-phone">
        {header}
        <Waiting text="The agency is on a break. The host can unlock all 60 missions on the TV." />
      </div>
    );
  }

  return (
    <div className="sm-phone">
      {header}

      {banner && <div className={`sm-banner ${banner.good ? 'good' : 'bad'}`} role="status">{banner.text}</div>}

      {priv.incoming ? (
        <div className="sm-dossier sm-pcard sm-alert" role="alertdialog" aria-labelledby="sm-acc-title">
          <span className="sm-stamp red" aria-hidden="true">Alert</span>
          <h2 id="sm-acc-title">{priv.incoming.from} thinks your mission is:</h2>
          <p className="sm-guess">“{priv.incoming.guess}”</p>
          {priv.mission && <p className="sm-small">Your real mission: <b>{priv.mission.text}</b></p>}
          <p>Be honest, agent. Were they right?</p>
          <div className="sm-row">
            <button className="big-btn wide" onClick={() => send({ type: 'verdict', accusation: priv.incoming!.id, right: true })}>Yes, busted</button>
            <button className="big-btn wide cream" onClick={() => send({ type: 'verdict', accusation: priv.incoming!.id, right: false })}>No, wrong!</button>
          </div>
        </div>
      ) : mode === 'pick' ? (
        <div className="sm-dossier sm-pcard">
          <span className="sm-label">Catch an agent</span>
          <h2>Who’s on a mission?</h2>
          <ul className="sm-pick">
            {others.map((a) => (
              <li key={a.id}>
                <button disabled={a.busy} onClick={() => { setTarget(a.id); setMode('guess'); }}>
                  <span className="av"><Character name={a.avatar as SvgName} mood="still" /></span>
                  <b>{a.name}</b><small>{a.codename}{a.busy ? ' · already accused' : ''}</small>
                </button>
              </li>
            ))}
            {others.length === 0 && <li className="sm-small">No other agents yet.</li>}
          </ul>
          <button className="linkish" onClick={() => setMode('mission')}>Back to my mission</button>
        </div>
      ) : mode === 'guess' && targetAgent ? (
        <form className="sm-dossier sm-pcard" onSubmit={(e) => { e.preventDefault(); if (guess.trim()) send({ type: 'accuse', target: targetAgent.id, guess: guess.trim() }); }}>
          <span className="sm-label">Accusing {targetAgent.codename}</span>
          <h2>What is {targetAgent.name} up to?</h2>
          <div className="field">
            <label htmlFor="sm-guess">Your guess</label>
            <textarea id="sm-guess" rows={3} maxLength={140} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="e.g. trying to make people say jingle" />
          </div>
          <p className="sm-small">Right: you get +1. Wrong: −1.</p>
          <button className="big-btn wide" type="submit" disabled={!guess.trim()}>Send accusation</button>
          <button type="button" className="linkish" onClick={() => setMode('pick')}>Pick someone else</button>
        </form>
      ) : (
        <>
          <div className={`sm-dossier sm-pcard sm-mission-card ${hidden ? 'closed' : ''}`} key={missionN}>
            <span className="sm-stamp red" aria-hidden="true">Top secret</span>
            <span className="sm-label">Your mission · {priv.mission?.type ?? '…'}</span>
            {hidden ? <p className="sm-hidden">Mission hidden. Tap “Show” when nobody’s looking.</p> : <p className="sm-mission">{priv.mission?.text ?? 'Waiting for orders…'}</p>}
            <button className="linkish" onClick={() => setHidden((h) => !h)}>{hidden ? 'Show' : 'Hide'} my mission</button>
          </div>

          {priv.outgoing && (
            <div className="sm-pending" role="status">
              Waiting for <b>{priv.outgoing.target}</b> to confess… <button className="linkish" onClick={() => send({ type: 'cancelAccuse' })}>Cancel</button>
            </div>
          )}

          <div className="sm-actions">
            <button className="big-btn wide" disabled={!priv.mission} onClick={() => { vibrate(40); send({ type: 'done' }); }}>Done! +2</button>
            <div className="sm-row">
              <button className="big-btn wide cream" disabled={!priv.mission || priv.skipsLeft <= 0} onClick={() => send({ type: 'skip' })}>
                Skip <small>({priv.skipsLeft} left)</small>
              </button>
              <button className="big-btn wide butter" disabled={!!priv.outgoing} onClick={() => setMode('pick')}>Catch an agent</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
