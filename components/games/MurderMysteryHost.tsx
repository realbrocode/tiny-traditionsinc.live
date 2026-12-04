'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { GAME_BY_SLUG } from '@/lib/games/registry';
import {
  murderMysteryReducer, initMystery, publicView, privateView, missingCore, awardWinners, tally,
  MIN_PLAYERS, type MMState, type MMAction,
} from '@/lib/games/murderMystery';
import type { Story } from '@/lib/games/mysteryStory';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, drumroll, fanfare, primeAudio, thump, tick } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, QR } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';
import MysteryDemo, { ExhibitCard } from './MysteryDemo';
import '@/app/murder-mystery.css';

const game = GAME_BY_SLUG['murder-mystery'];
const reducer = withHydrate(murderMysteryReducer);
const TIMER_MIN = 30;

function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  return <b className={`mm-clock ${left === 0 ? 'up' : ''}`} aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b>;
}

export default function MurderMysteryHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('murder-mystery', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<MMState, MMAction>('tt:game:murder-mystery', reducer, (seed) => initMystery({ seed }), { version: 1 });
  const [phonesOpen, setPhonesOpen] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const stRef = useRef(st);
  stRef.current = st;
  const live = unlocked && st.phase !== 'intro';

  // The full story only comes from the server, and only to an unlocked browser.
  useEffect(() => {
    if (!live || st.story) return;
    let gone = false;
    fetch('/api/mystery/story', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 403 ? 'This browser isn’t unlocked for Murder at the North Pole yet. Enter the code from your PDF.' : 'We couldn’t load the story.');
        const d = (await r.json()) as { story: Story };
        if (!gone) { setLoadErr(null); dispatch({ type: 'load', story: d.story }); }
      })
      .catch((e: Error) => { if (!gone) setLoadErr(e.message || 'We couldn’t load the story.'); });
    return () => { gone = true; };
  }, [live, st.story, dispatch]);

  const view = useMemo(() => publicView(st), [st]);
  const room = useHostRoom({
    game: 'murder-mystery', view,
    privateView: (id) => privateView(stRef.current, id),
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (id, a) => {
      if (a.type === 'vote') dispatch({ type: 'vote', voter: id, suspect: String(a.suspect), at: Date.now() });
      else if (a.type === 'awardVote' && (a.kind === 'performance' || a.kind === 'dressed')) dispatch({ type: 'awardVote', voter: id, kind: a.kind, target: String(a.target) });
    },
  });
  useEffect(() => { if (live && room.status === 'off' && !room.resuming) room.open(); }, [live, room.status, room.resuming]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reveal staging is TV-only theatre: 0 = tally, 1 = verdict, 2 = unmasked.
  const [stage, setStage] = useState(0);
  useEffect(() => { if (st.step !== 'reveal') setStage(0); }, [st.step]);
  useEffect(() => { if (st.step === 'reveal' && stage === 0) drumroll(1.8); }, [st.step, stage]);

  const story = st.story;
  const here = st.players.filter((p) => p.here);
  const cast = here.filter((p) => p.character);
  const charName = (id: string | null) => story?.characters.find((c) => c.id === id)?.name ?? '';
  const playerName = (id: string) => st.players.find((p) => p.id === id)?.name ?? 'A guest';
  const missing = missingCore(st);
  const winners = awardWinners(st);
  const result = view.result;
  const read = (text: string) => { primeAudio(); say(text, { force: true, interrupt: true, rate: 0.95 }); };

  const next = () => { primeAudio(); bell(CHIME.small); dispatch({ type: 'next' }); };

  const joinUrlShort = room.joinUrl?.replace(/^https?:\/\//, '').replace(/\/join\/.*/, '/join');
  const join = (big: boolean) => room.code && room.joinUrl ? (
    <div className={big ? 'mm-bigjoin' : 'mm-join'}>
      <QR url={room.joinUrl} />
      <div>
        {big ? <p>Scan with your phone camera, or go to <b>{joinUrlShort}</b> and type:</p> : <span className="mm-label">Late? Join at {joinUrlShort}</span>}
        <div className="room-code mm-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
          {room.code.split('').map((c, i) => <span key={i}>{c}</span>)}
        </div>
      </div>
    </div>
  ) : room.status === 'error' ? (
    <div className="mm-err"><p>{room.error}</p><button className="big-btn sm" onClick={room.open}>Try again</button></div>
  ) : <p className="mm-hint">Opening the doors…</p>;

  const reassignSelect = (playerId: string, current: string | null) => story && (
    <select className="mm-select" aria-label={`Character for ${playerName(playerId)}`} value={current ?? ''}
      onChange={(e) => e.target.value && dispatch({ type: 'reassign', character: e.target.value, to: playerId })}>
      {!current && <option value="">Watching</option>}
      {story.characters.map((c) => {
        const holder = st.players.find((p) => p.character === c.id && p.id !== playerId);
        return <option key={c.id} value={c.id}>{c.name}{holder ? ` (now ${holder.name})` : ''}</option>;
      })}
    </select>
  );

  const missingBanner = missing.length > 0 && st.step !== 'lobby' && (
    <div className="mm-warn" role="alert">
      <b>{missing.map(charName).join(', ')} {missing.length === 1 ? 'has' : 'have'} no phone.</b>
      <span>The story needs {missing.length === 1 ? 'this character' : 'these characters'}. Hand the dossier to another guest:</span>
      {missing.map((cid) => (
        <select key={cid} className="mm-select" aria-label={`Give ${charName(cid)} to`} value=""
          onChange={(e) => e.target.value && dispatch({ type: 'reassign', character: cid, to: e.target.value })}>
          <option value="">Give {charName(cid)} to…</option>
          {here.map((p) => <option key={p.id} value={p.id}>{p.name}{p.character ? ` (now ${charName(p.character)})` : ''}</option>)}
        </select>
      ))}
    </div>
  );

  const stepLabel = st.step === 'round' ? `Round ${st.round} of 3` : st.step === 'intro' ? 'The evening begins' : st.step === 'accuse' ? 'The accusation' : st.step === 'reveal' ? 'The reveal' : st.step === 'awards' ? 'Awards' : st.step === 'cast' ? 'Casting' : 'Guests arriving';

  const awardRows: { title: string; ids: string[]; blurb: string }[] = [
    { title: 'Sharpest Detective', ids: winners.detective.slice(0, 1), blurb: 'First to name the right suspect' },
    { title: 'Best Performance', ids: winners.performance, blurb: 'Voted by the guests' },
    { title: 'Best Dressed', ids: winners.dressed, blurb: 'Voted by the guests' },
  ];

  const body = () => {
    if (!unlocked) return <MysteryDemo game={game} onRedeem={redeem} />;
    if (!story) {
      return (
        <div className="mm-center">
          <section className="mm-paper">
            {loadErr ? <><h2>One moment…</h2><p>{loadErr}</p></> : <><h2>Setting the scene…</h2><p className="mm-type">Opening the Silver Bell Lounge.</p></>}
          </section>
        </div>
      );
    }
    switch (st.step) {
      case 'lobby': {
        const need = Math.max(0, MIN_PLAYERS - here.length);
        return (
          <div className="mm-split">
            <section className="mm-paper">
              <span className="mm-label">{story.title} · Christmas Eve, 1947</span>
              <h2>Guests, find your phones.</h2>
              {join(true)}
            </section>
            <section className="mm-side">
              <div className="mm-panel">
                <h3>{here.length ? `${here.length} guest${here.length === 1 ? '' : 's'} at the door` : 'Waiting for guests…'}</h3>
                <ul className="mm-roster">
                  {here.map((p) => (
                    <li key={p.id} className={room.roster.find((r) => r.id === p.id)?.online ? 'on' : 'off'}>
                      <span className="av"><Character name={p.avatar as SvgName} mood="still" /></span><b>{p.name}</b>
                    </li>
                  ))}
                </ul>
                <p className="mm-hint">6 to 12 guests play characters. More can join to watch and vote.</p>
              </div>
              <button className="big-btn" disabled={need > 0} onClick={() => { primeAudio(); bell(CHIME.start); dispatch({ type: 'cast' }); }}>
                {need > 0 ? `Need ${need} more` : 'Cast the suspects'}
              </button>
            </section>
          </div>
        );
      }
      case 'cast':
        return (
          <div className="mm-col">
            <section className="mm-paper">
              <span className="mm-label">The guest list · check your phone for your secret dossier</span>
              <table className="mm-table">
                <thead><tr><th>Guest</th><th>Plays</th><th>Wear</th><th><span className="sr-only">Reassign</span></th></tr></thead>
                <tbody>
                  {here.map((p) => {
                    const c = story.characters.find((x) => x.id === p.character);
                    return (
                      <tr key={p.id}>
                        <td><b>{p.name}</b></td>
                        <td>{c ? <span className="mm-who"><span className="av"><Character name={c.avatar} mood="still" /></span><span><b>{c.name}</b><small>{c.role}</small></span></span> : <i>Watching (votes too)</i>}</td>
                        <td className="mm-type">{c?.costume}</td>
                        <td>{reassignSelect(p.id, p.character)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
            {missingBanner}
            <div className="mm-row">
              <button className="pill-btn" onClick={() => dispatch({ type: 'reshuffle', seed: freshSeed() })}>Reshuffle</button>
              <button className="big-btn" onClick={next}>Begin the evening</button>
            </div>
          </div>
        );
      case 'intro':
      case 'round': {
        const text = st.step === 'intro' ? story.narration.intro : story.narration.rounds[st.round as 1 | 2 | 3];
        const exhibits = st.step === 'round' ? story.exhibits.filter((e) => e.round === st.round) : [];
        const earlier = story.exhibits.filter((e) => e.round < st.round && st.opened.includes(e.id));
        return (
          <div className="mm-col">
            {missingBanner}
            <div className="mm-split">
              <section className="mm-paper mm-narration pop" key={`${st.step}${st.round}`}>
                <span className="mm-label">{st.step === 'intro' ? 'Christmas Eve, 1947 · The Silver Bell Lounge' : `Round ${st.round} · ${st.round === 3 ? 'Last call' : st.round === 2 ? 'Rumours' : 'First impressions'}`}</span>
                <p className="mm-type">{text}</p>
                <button className="pill-btn" onClick={() => read(text)}>Read aloud</button>
              </section>
              <section className="mm-side">
                {exhibits.map((e) => (
                  <ExhibitCard key={e.id} {...e} open={st.opened.includes(e.id)}
                    onOpen={() => { primeAudio(); thump(); dispatch({ type: 'open', exhibit: e.id }); }} />
                ))}
                {earlier.length > 0 && (
                  <div className="mm-panel mm-earlier">
                    <span className="mm-label">Evidence so far</span>
                    <ul>{earlier.map((e) => <li key={e.id}><b>Exhibit {e.id}</b> {e.title}</li>)}</ul>
                  </div>
                )}
                {st.step === 'round' && (
                  <div className="mm-panel mm-timer">
                    {st.timerEndsAt ? <><Countdown endsAt={st.timerEndsAt} /><button className="pill-btn" onClick={() => dispatch({ type: 'timer', endsAt: null })}>Stop timer</button></>
                      : <button className="pill-btn" onClick={() => { tick(); dispatch({ type: 'timer', endsAt: Date.now() + TIMER_MIN * 60_000 }); }}>Start a {TIMER_MIN}-minute timer</button>}
                  </div>
                )}
                <p className="mm-hint">{st.step === 'intro' ? 'Read your dossier, get into character, and mingle.' : 'New clues just arrived on everyone’s phone. Mingle, trade gossip, and lie if you must.'}</p>
                <button className="big-btn" onClick={next}>
                  {st.step === 'intro' ? 'Start round 1' : st.round === 3 ? 'Time to accuse' : `Start round ${st.round + 1}`}
                </button>
                {join(false)}
              </section>
            </div>
          </div>
        );
      }
      case 'accuse':
        return (
          <div className="mm-col">
            <section className="mm-paper">
              <span className="mm-label">The accusation · vote on your phone</span>
              <h2>Who poisoned {story.victim.name}?</h2>
              <ul className="mm-cast-grid">
                {view.suspects.map((c) => (
                  <li key={c.id}><span className="av"><Character name={c.avatar as SvgName} mood="still" /></span><b>{c.name}</b><small>{c.role}</small></li>
                ))}
              </ul>
            </section>
            <div className="mm-row">
              <span className="mm-count"><b>{view.voted.length}</b> of {here.length} voted</span>
              <button className="big-btn" onClick={() => { primeAudio(); dispatch({ type: 'closeVoting' }); }}>Close the vote</button>
            </div>
          </div>
        );
      case 'reveal': {
        if (!result) return null;
        const accused = tally(st).filter((t) => t.votes === (result.tally[0]?.votes ?? -1)).map((t) => charName(t.character));
        const verdict = `The room accused ${accused.length ? accused.join(' and ') : 'nobody'}. ${result.confession}`;
        const unmask = `The killer was ${charName(result.killer)}, played by ${result.killerPlayer ? playerName(result.killerPlayer) : 'nobody tonight'}.`;
        const max = Math.max(1, ...result.tally.map((t) => t.votes));
        return (
          <div className="mm-col">
            <section className="mm-paper mm-tally">
              <span className="mm-label">The votes are in</span>
              <ul>
                {result.tally.map((t, i) => (
                  <li key={t.character} style={{ ['--w' as string]: `${(t.votes / max) * 100}%`, ['--d' as string]: `${i * 0.35}s` }}>
                    <b>{charName(t.character)}</b><span className="bar" /><span className="n">{t.votes}</span>
                  </li>
                ))}
                {!result.tally.length && <li><b>No votes were cast.</b></li>}
              </ul>
            </section>
            {stage >= 1 && (
              <section className="mm-paper mm-narration pop">
                <span className="mm-label">{result.caught ? 'Caught' : 'Got away'}</span>
                <p className="mm-type">{verdict}</p>
              </section>
            )}
            {stage >= 2 && (
              <section className="mm-paper mm-unmask pop">
                <span className="mm-stamp" aria-hidden="true">{result.caught ? 'Case closed' : 'Unsolved'}</span>
                <span className="av"><Character name={(story.characters.find((c) => c.id === result.killer)?.avatar ?? 'gingerbread') as SvgName} mood="gasp" /></span>
                <h2>{unmask}</h2>
              </section>
            )}
            <div className="mm-row">
              {stage === 0 && <button className="big-btn" onClick={() => { setStage(1); read(verdict); }}>Read the verdict</button>}
              {stage === 1 && <button className="big-btn" onClick={() => { setStage(2); fanfare(); if (result.caught) confetti(120); read(unmask); }}>Unmask</button>}
              {stage === 2 && <button className="big-btn" onClick={() => { primeAudio(); dispatch({ type: 'awards' }); }}>Award time</button>}
            </div>
          </div>
        );
      }
      case 'awards':
        return (
          <div className="mm-col">
            <section className="mm-paper">
              <span className="mm-label">Vote on your phone</span>
              <h2>Best Performance and Best Dressed</h2>
              <p>{Object.keys(st.awardVotes.performance).length} votes for Best Performance · {Object.keys(st.awardVotes.dressed).length} for Best Dressed</p>
            </section>
            <div className="mm-row"><button className="big-btn" onClick={() => { bell(CHIME.end); confetti(140); dispatch({ type: 'finish' }); }}>Show the awards</button></div>
          </div>
        );
      default: return null;
    }
  };

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => dispatch({ type: 'restart', seed: freshSeed() })}
      lede="Christmas Eve, 1947. The owner of the Silver Bell Lounge has been poisoned, and the guilty party is at your party. Everyone gets a secret character on their phone. Gossip, lie, and find out who did it."
      nav={unlocked && st.phase === 'play' ? <span className="mm-nav">{stepLabel}</span> : undefined}
      demoNote={!unlocked ? 'Free preview' : null}
      phones={unlocked ? <PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Each phone gets its own secret dossier. Keep your screen to yourself!" /> : undefined}
      phonesOpen={phonesOpen} players={here.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Case closed', title: <>Thank you,<br />detectives</>,
        lede: result?.caught ? 'Justice is served at the Silver Bell Lounge. Merry Christmas!' : 'The guilty party slipped out into the snow. Merry Christmas, all the same!',
        winners: awardRows.flatMap((a) => a.ids.slice(0, 1).map(playerName)),
        extra: (
          <div className="mm-awards mm-noir">
            {awardRows.map((a) => (
              <div key={a.title} className="mm-paper mm-award">
                <span className="mm-label">{a.title}</span>
                <b>{a.ids.length ? a.ids.map(playerName).join(' & ') : 'Nobody this time'}</b>
                <small>{a.blurb}</small>
              </div>
            ))}
          </div>
        ),
        cast: ['eggnog', 'snowglobe', 'gingerbread', 'holly', 'sleigh'],
      }}
    >
      {unlocked ? <div className={`mm-stage mm-noir mm-${st.step}`}>{body()}</div> : st.phase !== 'intro' && body()}
    </HostShell>
  );
}
