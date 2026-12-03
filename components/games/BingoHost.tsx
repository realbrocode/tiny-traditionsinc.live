'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HostShell } from '../host/HostShell';
import { Character } from '../cast/Character';
import { Icon } from '../ui/Icon';
import { BingoCardView } from '../ui/BingoCardView';
import { GAME_BY_SLUG, ETSY_SHOP_URL } from '@/lib/games/registry';
import { BINGO_ART, BINGO_WORDS } from '@/lib/content';
import { bingoReducer, initBingo, called, latest, canDraw, bingoCard, winningLines, type BingoState, type BingoAction } from '@/lib/games/bingo';
import { freshSeed } from '@/lib/rng';
import { usePersistedReducer, withHydrate } from '@/lib/usePersistedReducer';
import { useUnlock } from '@/lib/useUnlock';
import { bell, CHIME, tumble, fanfare, boop, primeAudio, pop } from '@/lib/audio';
import { say } from '@/lib/speech';
import { confetti } from '@/lib/fx';
import { useHostRoom, PhonesPanel, PlayerStrip } from '../room/HostRoom';
import type { SvgName } from '@/lib/svg.generated';

const game = GAME_BY_SLUG.bingo;
const reducer = withHydrate(bingoReducer);
const CALL_LINES = ['Next up…', 'Look for…', 'Who has…', 'Find the…', 'Daub it if you’ve got…', 'Ooh, it’s…'];

export default function BingoHost({ serverUnlocked }: { serverUnlocked: boolean }) {
  const { unlocked, redeem } = useUnlock('bingo', serverUnlocked);
  const [st, dispatch] = usePersistedReducer<BingoState, BingoAction>('tt:game:bingo', reducer, (seed) => initBingo({ seed, demoLimit: serverUnlocked ? null : game.demo.limit }), { version: 1 });
  const [phase, setPhase] = useState<'idle' | 'tumble' | 'reveal'>('idle');
  const [shown, setShown] = useState<string | null>(latest(st));
  const [checkNo, setCheckNo] = useState<number | null>(null);
  const [claimShown, setClaimShown] = useState<number>(st.claims.at(-1)?.id ?? 0);
  const [phonesOpen, setPhonesOpen] = useState(false);
  const calledList = called(st);
  const calledSet = useMemo(() => new Set(calledList), [calledList.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (unlocked && st.demoLimit !== null) dispatch({ type: 'unlock' }); }, [unlocked, st.demoLimit, dispatch]);

  const room = useHostRoom({
    game: 'bingo',
    view: { game: 'bingo', phase: st.phase, called: phase === 'tumble' ? calledList.slice(0, -1) : calledList, latest: phase === 'tumble' ? null : latest(st), cards: st.cards, claim: st.claims.at(-1) ?? null, winners: st.winners, demoOver: st.demoLimit !== null && st.drawn >= st.demoLimit },
    onPlayers: (players) => dispatch({ type: 'players', players }),
    onAction: (playerId, action) => { if (action.type === 'claim') dispatch({ type: 'claim', playerId }); },
  });

  const draw = useCallback(() => {
    if (phase === 'tumble') return;
    primeAudio();
    if (!canDraw(st)) return;
    dispatch({ type: 'draw' });
  }, [phase, st, dispatch]);

  // Each new draw: tumble in the globe, ball rolls out, then the big reveal.
  useEffect(() => {
    if (st.drawId === 0) { setShown(null); return; }
    const word = latest(st);
    if (!word) return;
    setPhase('tumble');
    tumble(1.1);
    const t1 = setTimeout(() => {
      setShown(word); setPhase('reveal'); pop(); bell(CHIME.small);
      say(`${CALL_LINES[st.drawn % CALL_LINES.length]} ${word}!`, { force: true, interrupt: true });
    }, 1300);
    return () => clearTimeout(t1);
  }, [st.drawId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-draw every N seconds.
  useEffect(() => {
    if (!st.auto || st.phase !== 'play') return;
    const t = setInterval(() => dispatch({ type: 'draw' }), st.autoSec * 1000);
    return () => clearInterval(t);
  }, [st.auto, st.autoSec, st.phase, dispatch]);

  // Claims from phones. Claims restored from a saved game don't pop up again.
  const claim = st.claims.at(-1);
  const mountedAt = useMemo(() => Date.now(), []);
  useEffect(() => { if (Date.now() - mountedAt < 600 && claim) setClaimShown(claim.id); }, [claim?.id, mountedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!claim || claim.id <= claimShown || Date.now() - mountedAt < 600) return;
    if (claim.ok) { fanfare(); confetti(220); say(`Bingo! ${claim.name} wins!`, { force: true }); }
    else { boop(); say(`Not yet, ${claim.name}!`, { force: true }); }
    room.sendTo(claim.playerId, { kind: 'claim', ok: claim.ok });
  }, [claim?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.phase !== 'play' || document.querySelector('.overlay') || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') { e.preventDefault(); draw(); }
      else if (e.key === 'a' || e.key === 'A') dispatch({ type: 'auto', on: !st.auto });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase, st.auto, draw, dispatch]);

  const demoOver = st.demoLimit !== null && st.drawn >= st.demoLimit;
  const allDone = st.drawn >= st.order.length;
  const left = st.demoLimit !== null ? Math.max(0, st.demoLimit - st.drawn) : null;
  const claimOpen = claim && claim.id > claimShown && Date.now() - mountedAt >= 600;

  const settings = (
    <div className="toggle-row">
      <label>Auto-draw every<small>Press A to start or stop auto-draw</small></label>
      <span className="stepper">
        <button aria-label="Faster" onClick={() => dispatch({ type: 'autoSec', sec: st.autoSec - 2 })}>−</button>
        <output>{st.autoSec}s</output>
        <button aria-label="Slower" onClick={() => dispatch({ type: 'autoSec', sec: st.autoSec + 2 })}>+</button>
      </span>
    </div>
  );

  return (
    <HostShell
      game={game} phase={st.phase} unlocked={unlocked} onRedeem={redeem}
      onStart={() => dispatch({ type: 'start' })}
      onRestart={() => { dispatch({ type: 'restart', seed: freshSeed() }); setShown(null); setPhase('idle'); }}
      lede="Pepper calls the pictures, the TV keeps the board. Play with the printed cards, or add phones and everyone gets their own digital card."
      nav={<nav className="seg" aria-label="Bingo controls"><button className="pill-btn" onClick={() => setCheckNo(1)}>Check a card</button><button className="pill-btn" onClick={() => dispatch({ type: 'finish' })}>Finish</button></nav>}
      settings={settings}
      demoNote={left !== null ? `Demo · ${left} calls left` : null}
      phones={<PhonesPanel room={room} onClose={() => setPhonesOpen(false)} hint="Each phone gets its own card. Tap pictures to daub, then hit BINGO!" />}
      phonesOpen={phonesOpen} players={st.players.length} onPhonesOpen={setPhonesOpen}
      end={{
        sticker: 'Game over!', title: <>Bingo<br />champions!</>,
        winners: st.winners.map((id) => st.players.find((p) => p.id === id)?.name).filter(Boolean) as string[],
        lede: st.winners.length ? `Congratulations ${st.winners.map((id) => st.players.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}! Merry Christmas from the Tiny Village.` : 'Thanks for playing! Merry Christmas from all of us in the Tiny Village.',
        cast: ['penguin', 'star', 'snowman', 'gingerbread', 'elf'],
      }}
    >
      {st.players.length > 0 && <PlayerStrip players={st.players} activeId={null} />}
      <div className="bg-grid">
        <section className="bg-caller" aria-live="polite">
          <div className="bg-stage">
            <SnowGlobe spinning={phase === 'tumble'} />
            <div className={`bg-ball ${phase === 'tumble' ? 'rolling' : ''}`} key={st.drawId} aria-hidden="true" />
            <div className="bg-reveal">
              {shown ? (
                <div className="tt-card bg-called pop" key={`${st.drawId}-${phase}`}>
                  <span className="tag">Call {st.order.indexOf(shown) + 1} · Pepper says</span>
                  <div className="bg-icon"><Character name={BINGO_ART[shown]} mood="hop" moodKey={st.drawId} /></div>
                  <h2>{shown}</h2>
                </div>
              ) : (
                <div className="tt-card bg-called peek">
                  <div className="peeker"><Character name="penguin" mood="bounce" /></div>
                  <span className="tag">Pepper’s ready</span>
                  <h2 className="sm">Tap DRAW to call the first picture</h2>
                </div>
              )}
            </div>
          </div>
          {demoOver && phase !== 'tumble' ? (
            <div className="bg-upsell">
              <p><b>That’s the 10-call demo!</b> Unlock all 45 pictures with the code in your Bingo PDF.</p>
              <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
            </div>
          ) : (
            <div className="bg-controls">
              <button className="big-btn" onClick={draw} disabled={phase === 'tumble' || allDone}>{allDone ? 'All called!' : 'DRAW'}</button>
              <button className={`pill-btn ${st.auto ? 'butter' : ''}`} aria-pressed={st.auto} onClick={() => { primeAudio(); dispatch({ type: 'auto', on: !st.auto }); }}>
                <Icon name={st.auto ? 'pause' : 'play'} size={16} /> Auto {st.auto ? `· every ${st.autoSec}s` : ''}
              </button>
            </div>
          )}
        </section>

        <section className="bg-board" aria-label={`Called so far: ${calledList.length} of ${BINGO_WORDS.length}`}>
          <h3><span>Called</span> <b>{phase === 'tumble' ? calledList.length - 1 : calledList.length}</b> / {BINGO_WORDS.length}</h3>
          <div className="bg-tiles">
            {BINGO_WORDS.map((w) => {
              const isLatest = w === shown && phase === 'reveal';
              const on = calledSet.has(w) && !(phase === 'tumble' && w === latest(st));
              return (
                <div key={w} className={`bg-tile ${on ? 'on' : ''} ${isLatest ? 'latest' : ''}`}>
                  <span className="bicon"><Character name={BINGO_ART[w]} mood="still" /></span>
                  <span>{w}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {checkNo !== null && (
        <CardChecker n={checkNo} setN={setCheckNo} calledSet={calledSet} onClose={() => setCheckNo(null)} />
      )}

      {claimOpen && claim && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Bingo claim">
          <div className={`sheet claim-sheet ${claim.ok ? 'ok' : 'no'}`}>
            <div className="claim-head">
              <span className="claim-av"><Character name={claim.ok ? (st.players.find((p) => p.id === claim.playerId)?.avatar as SvgName ?? 'star') : 'penguin'} mood={claim.ok ? 'cheer' : 'gasp'} /></span>
              <div>
                <span className="tag">{claim.name} · card {claim.card}</span>
                <h2>{claim.ok ? 'BINGO!' : 'Not yet!'}</h2>
                <p>{claim.ok ? `${claim.name} has a line. Everyone else, keep going for second place!` : `Nice try, ${claim.name}. Pepper checked: no full line yet. Back to daubing!`}</p>
              </div>
            </div>
            {claim.ok && <BingoCardView cells={bingoCard(claim.card)} called={calledSet} win={claim.lines} compact />}
            <div className="row"><button className="big-btn sm" autoFocus onClick={() => setClaimShown(claim.id)}>Keep playing</button>
              {claim.ok && <button className="big-btn sm butter" onClick={() => { setClaimShown(claim.id); dispatch({ type: 'finish' }); }}>End game</button>}</div>
          </div>
        </div>
      )}
    </HostShell>
  );
}

function SnowGlobe({ spinning }: { spinning: boolean }) {
  const balls = ['#FF4F2E', '#FFD465', '#1F5C46', '#FFFFFF', '#7DBE9C', '#FF4F2E', '#FFD465', '#FFFFFF', '#1F5C46', '#FF6B4F'];
  return (
    <svg className={`globe ${spinning ? 'spin' : ''}`} viewBox="0 0 200 220" aria-hidden="true">
      <circle cx="100" cy="92" r="84" fill="#C9D8EC" opacity=".55" />
      <circle cx="100" cy="92" r="84" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="4" />
      <path d="M28 128 Q100 100 172 128 Q160 168 100 176 Q40 168 28 128 Z" fill="#fff" opacity=".9" />
      {balls.map((c, i) => (
        <circle key={i} className="gball" style={{ animationDelay: `${(i * 0.11).toFixed(2)}s`, ['--dx' as string]: `${((i * 37) % 60) - 30}px` }}
          cx={52 + ((i * 29) % 100)} cy={118 + ((i * 13) % 34)} r="12" fill={c} stroke="#17120F" strokeOpacity=".12" strokeWidth="2" />
      ))}
      <path d="M46 40 Q64 22 92 16" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".85" />
      <path d="M40 166 L160 166 L174 212 L26 212 Z" fill="#FF4F2E" />
      <rect x="32" y="158" width="136" height="16" rx="8" fill="#E23E1F" />
      <path d="M60 192 H140" stroke="#FFD465" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function CardChecker({ n, setN, calledSet, onClose }: { n: number; setN: (n: number) => void; calledSet: Set<string>; onClose: () => void }) {
  const cells = bingoCard(n);
  const win = winningLines(cells, calledSet);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Check a card" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet checker">
        <button className="close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        <h2>Check a card</h2>
        <div className="checker-pick">
          <span className="stepper">
            <button aria-label="Previous card" onClick={() => setN(Math.max(1, n - 1))}>−</button>
            <label className="sr-only" htmlFor="card-no">Card number</label>
            <input id="card-no" type="number" min={1} max={999} value={n} onChange={(e) => setN(Math.max(1, Math.min(999, Number(e.target.value) || 1)))} />
            <button aria-label="Next card" onClick={() => setN(Math.min(999, n + 1))}>+</button>
          </span>
          <p className={`verdict ${win.length ? 'yes' : ''}`}>{win.length ? `Card ${n} has BINGO!` : `Card ${n}: no line yet`}</p>
        </div>
        <BingoCardView cells={cells} called={calledSet} win={win} cardNo={n} compact />
        <p className="fine">Card numbers match the printed cards (Card 01 to 30). Phone players get their number on their screen.</p>
      </div>
    </div>
  );
}
