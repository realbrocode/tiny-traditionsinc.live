'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import {
  secretMissionReducer, initSecretMission, publicView, privateView, dbSync, leaderboard, completedMissions, awards,
  MISSION_TYPES, KIDS_TYPES, type SMState, type SMAction,
} from '@/lib/games/secretMission';
import { MISSIONS, type MissionType } from '@/lib/content';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, boop, buzz, CHIME, fanfare, primeAudio } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, QR } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';
import '@/app/secret-mission.css';

const game = GAME_BY_SLUG['secret-mission'];
const reducer = withHydrate(secretMissionReducer);
const TYPE_BLURB: Record<MissionType, string> = { 'Say it': 'Get someone to say it', 'Do it': 'Pull off a move', Sneaky: 'Stay undercover' };

export function Stamp({ children, tone = 'red' }: { children: React.ReactNode; tone?: 'red' | 'gold' }) {
  return <span className={`sm-stamp ${tone}`} aria-hidden="true">{children}</span>;
}

export default function SecretMissionHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('secret-mission', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<SMState, SMAction>('tt:game:secret-mission', reducer,
    (seed) => initSecretMission({ seed, demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const stRef = useRef(st);
  stRef.current = st;

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const view = useMemo(() => publicView(st), [st]);
  const sync = useMemo(() => dbSync(st), [st]);
  const room = useHostRoom({
    game: 'secret-mission', view, sync,
    privateView: (id) => privateView(stRef.current, id),
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (id, a) => {
      if (a.type === 'done') dispatch({ type: 'done', agent: id });
      else if (a.type === 'skip') dispatch({ type: 'skip', agent: id });
      else if (a.type === 'accuse') dispatch({ type: 'accuse', by: id, target: String(a.target), guess: String(a.guess ?? '') });
      else if (a.type === 'cancelAccuse') dispatch({ type: 'cancelAccuse', by: id });
      else if (a.type === 'verdict') dispatch({ type: 'verdict', agent: id, accusation: Number(a.accusation), right: Boolean(a.right) });
    },
  });

  // This game needs phones: open the room as soon as the party starts.
  useEffect(() => { if (st.phase === 'play' && room.status === 'off' && !room.resuming) room.open(); }, [st.phase, room.status, room.resuming]); // eslint-disable-line react-hooks/exhaustive-deps

  // Toasts for completed missions and catches. Mission text never shows on the TV.
  const [toast, setToast] = useState<SMState['event']>(null);
  const seen = useRef(st.event?.id ?? 0);
  useEffect(() => {
    const e = st.event;
    if (!e || e.id === seen.current) return;
    seen.current = e.id;
    setToast(e);
    const who = st.agents.find((a) => a.id === e.agent)?.codename ?? 'An agent';
    const other = st.agents.find((a) => a.id === e.other)?.codename ?? 'an agent';
    if (e.kind === 'done') { bell(CHIME.big); confetti(60); say(`Mission complete! ${who}.`, { interrupt: true }); }
    else if (e.kind === 'busted') { buzz(); setTimeout(fanfare, 250); say(`Busted! ${other} caught ${who}!`, { interrupt: true }); }
    else boop();
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [st.event]); // eslint-disable-line react-hooks/exhaustive-deps

  const board = leaderboard(st);
  const done = completedMissions(st);
  const aw = awards(st);
  const typeCounts = Object.fromEntries(MISSION_TYPES.map((t) => [t, MISSIONS.filter((m) => m.type === t).length]));
  const kids = st.types.length === KIDS_TYPES.length && KIDS_TYPES.every((t) => st.types.includes(t));
  const name = (id?: string) => st.agents.find((a) => a.id === id);
  const left = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.completed) : null;

  const main = () => {
    primeAudio();
    if (st.step === 'lobby') { if (st.agents.length) { bell(CHIME.start); dispatch({ type: 'begin' }); } }
    else if (st.step === 'debrief') dispatch({ type: 'revealNext' });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.key === 'ArrowRight') { e.preventDefault(); main(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const joinCorner = room.code && room.joinUrl && (
    <div className="sm-join">
      <QR url={room.joinUrl} />
      <div>
        <span className="sm-label">Join at</span>
        <b>{room.joinUrl.replace(/^https?:\/\//, '').replace(/\/join\/.*/, '/join')}</b>
        <div className="room-code sm-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
          {room.code.split('').map((c, i) => <span key={i}>{c}</span>)}
        </div>
      </div>
    </div>
  );

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart', seed: freshSeed() })}
      lede="Welcome to the Top Secret Elf Agency. Every guest gets a secret mission on their phone. Pull it off without anyone noticing, and catch the other agents in the act."
      nav={st.step === 'live' || st.step === 'demo' ? <nav className="seg" aria-label="Game"><button className="pill-btn" onClick={() => dispatch({ type: 'debrief' })}>End & debrief</button></nav> : undefined}
      demoNote={left !== null ? `Demo · ${left} missions left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Each phone gets its own secret mission. Don’t let anyone see your screen!" />}
      phonesOpen={phonesOpen} players={st.agents.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Case closed', title: <>Mission<br />debrief</>,
        lede: aw[0] ? `${aw[0].agent.codename} (${aw[0].agent.name}) is the Top Agent of the Elf Agency. This file will self-destruct. Merry Christmas!` : 'Thanks for playing, agents. This file will self-destruct. Merry Christmas!',
        winners: aw.map((a) => a.agent.name),
        extra: aw.length > 0 && (
          <div className="sm-awards">
            {aw.map((a) => (
              <div key={a.title} className="sm-dossier sm-award">
                <Stamp tone="gold">{a.title}</Stamp>
                <span className="av"><Character name={a.agent.avatar as SvgName} mood="cheer" /></span>
                <b>{a.agent.codename}</b>
                <span>{a.agent.name} · {a.blurb}</span>
              </div>
            ))}
          </div>
        ),
        cast: ['elf', 'gifttag', 'santa', 'penguin', 'elf'],
      }}
    >
      <div className="sm-stage">
        {st.step === 'lobby' && (
          <div className="sm-lobby">
            <section className="sm-dossier sm-brief">
              <Stamp>Top secret</Stamp>
              <span className="sm-label">Top Secret Elf Agency · Briefing</span>
              <h2>Agents, report for duty</h2>
              {room.code && room.joinUrl ? (
                <div className="sm-bigjoin">
                  <QR url={room.joinUrl} />
                  <div>
                    <p>Scan with your phone camera, or go to <b>{room.joinUrl.replace(/^https?:\/\//, '').replace(/\/join\/.*/, '/join')}</b> and type:</p>
                    <div className="room-code sm-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
                      {room.code.split('').map((c, i) => <span key={i}>{c}</span>)}
                    </div>
                  </div>
                </div>
              ) : room.status === 'error' ? (
                <div className="sm-err"><p>{room.error}</p><button className="big-btn sm" onClick={room.open}>Try again</button></div>
              ) : <p>Opening a secure line…</p>}
            </section>

            <section className="sm-side">
              <div className="sm-panel">
                <h3>{st.agents.length ? `${st.agents.length} agent${st.agents.length === 1 ? '' : 's'} on file` : 'Waiting for agents…'}</h3>
                <ul className="sm-roster">
                  {st.agents.map((a) => (
                    <li key={a.id} className={room.roster.find((p) => p.id === a.id)?.online ? 'on' : 'off'}>
                      <span className="av"><Character name={a.avatar as SvgName} mood="still" /></span>
                      <b>{a.codename}</b><span>{a.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="sm-panel">
                <h3>Missions in play</h3>
                <div className="sm-types" role="group" aria-label="Mission types">
                  {MISSION_TYPES.map((t) => {
                    const on = st.types.includes(t);
                    return (
                      <button key={t} className={`sm-type ${on ? 'on' : ''}`} aria-pressed={on}
                        onClick={() => dispatch({ type: 'types', types: on ? st.types.filter((x) => x !== t) : [...st.types, t] })}>
                        <b>{t}</b><small>{TYPE_BLURB[t]} · {typeCounts[t]}</small>
                      </button>
                    );
                  })}
                </div>
                <button className={`pill-btn sm-kids ${kids ? 'on' : ''}`} aria-pressed={kids}
                  onClick={() => dispatch({ type: 'types', types: kids ? [...MISSION_TYPES] : [...KIDS_TYPES] })}>
                  Kids mode {kids ? 'on' : 'off'}
                </button>
              </div>
              <button className="big-btn" onClick={main} disabled={!st.agents.length}>Start the missions</button>
            </section>
          </div>
        )}

        {(st.step === 'live' || st.step === 'demo') && (
          <div className="sm-live">
            <section className="sm-dossier sm-board" aria-label="Leaderboard">
              <Stamp>Classified</Stamp>
              <span className="sm-label">Agency leaderboard</span>
              <ol>
                {board.map((a, i) => (
                  <li key={a.id} className={toast && (toast.agent === a.id || toast.other === a.id) ? 'flash' : ''}>
                    <span className="rank">{i + 1}</span>
                    <span className="av"><Character name={a.avatar as SvgName} mood={i === 0 && a.score > 0 ? 'bounce' : 'still'} /></span>
                    <b>{a.codename}</b>
                    <span className="real">{a.name}</span>
                    {st.accusations.some((c) => c.target === a.id) && <span className="sus">under suspicion</span>}
                    <span className="pts">{a.score}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="sm-side">
              <div className="sm-panel sm-stats">
                <div><b>{st.completed}</b><span>missions done</span></div>
                <div><b>{st.agents.reduce((n, a) => n + a.caught, 0)}</b><span>agents busted</span></div>
              </div>
              {joinCorner}
              {st.step === 'demo' ? (
                <div className="bg-upsell">
                  <p><b>That’s the {st.demoLimit}-mission demo!</b> Unlock all 60 missions with the code in your Secret Mission PDF.</p>
                  <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
                </div>
              ) : <p className="sm-hint">Missions stay on the phones. Spot something odd? Tap <b>Catch an agent</b>.</p>}
            </section>
          </div>
        )}

        {st.step === 'debrief' && (
          <div className="sm-debrief">
            {st.reveal === 0 ? (
              <div className="sm-dossier sm-case pop" key="intro">
                <Stamp>Declassified</Stamp>
                <span className="sm-label">Mission debrief</span>
                <h2>{done.length ? `${done.length} mission${done.length === 1 ? '' : 's'} pulled off tonight` : 'No missions completed. Suspicious…'}</h2>
                <p>Let’s open the files, one by one.</p>
              </div>
            ) : (() => {
              const d = done[st.reveal - 1];
              return d && (
                <div className="sm-dossier sm-case pop" key={st.reveal}>
                  <Stamp>Mission complete</Stamp>
                  <span className="sm-label">Case file {st.reveal} of {done.length} · {d.mission.type}</span>
                  <div className="sm-case-who">
                    <span className="av"><Character name={d.agent.avatar as SvgName} mood="cheer" moodKey={st.reveal} /></span>
                    <h2>{d.agent.codename} <small>({d.agent.name})</small></h2>
                  </div>
                  <p className="sm-mission">“{d.mission.text}”</p>
                </div>
              );
            })()}
            <button className="big-btn" onClick={main}>{st.reveal >= done.length ? 'Show the awards' : 'Next file'}</button>
          </div>
        )}

        {toast && (
          <div className={`sm-toast ${toast.kind}`} role="status" key={toast.id}>
            <Stamp tone={toast.kind === 'done' ? 'gold' : 'red'}>{toast.kind === 'done' ? 'Mission complete!' : toast.kind === 'busted' ? 'Busted!' : 'Wrong guess!'}</Stamp>
            <p>
              {toast.kind === 'done' && <><b>{name(toast.agent)?.codename}</b> pulled one off. +2</>}
              {toast.kind === 'busted' && <><b>{name(toast.other)?.codename}</b> caught <b>{name(toast.agent)?.codename}</b>! +1</>}
              {toast.kind === 'miss' && <><b>{name(toast.other)?.codename}</b> accused <b>{name(toast.agent)?.codename}</b>… and was wrong. −1</>}
            </p>
          </div>
        )}
      </div>
    </HostShell>
  );
}
