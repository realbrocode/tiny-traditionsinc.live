import Link from 'next/link';
import { cookies } from 'next/headers';
import { Backdrop } from '@/components/scene/Backdrop';
import { Logo } from '@/components/ui/Logo';
import { Character } from '@/components/cast/Character';
import { TvPreview } from '@/components/landing/TvPreview';
import { UnlockNotice } from '@/components/landing/UnlockNotice';
import { GAMES, ETSY_SHOP_URL, type GameMeta } from '@/lib/games/registry';
import { UNLOCK_COOKIE, isUnlocked, readToken } from '@/lib/server/unlock';
import './landing.css';

const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const gameCount = NUMBER_WORDS[GAMES.length] ?? String(GAMES.length);

const PHONES: Record<GameMeta['phones'], string> = { none: 'No phones needed', optional: 'Phones optional', best: 'Best with phones' };

const FAQ: { q: string; a: React.ReactNode }[] = [
  { q: 'Do we need to download an app?', a: 'No. The game runs in a web browser on your TV or laptop, and everyone’s phone joins by scanning a QR code. Nobody signs up for anything.' },
  { q: 'What kind of TV works?', a: 'Any TV with a web browser, or cast a laptop, tablet or phone to it (AirPlay, Chromecast, or an HDMI cable). A laptop on the coffee table works too.' },
  { q: 'Do we have to use phones?', a: 'Never. Every game works in solo mode: one screen, one person tapping, everyone shouting. Phones add secret votes and buzzers when you want them.' },
  { q: 'What if the Wi-Fi drops?', a: 'Once a game has loaded, solo mode keeps working offline. Add it to your home screen and it opens like an app. Phones need a connection.' },
  { q: 'How does the free demo work?', a: 'Every game has a short demo, so you can try it before you buy. The full game unlocks with the QR code or code printed in your Etsy PDF.' },
  { q: 'What do you keep about us?', a: 'Almost nothing. Phone players type a first name, and the whole room is deleted 12 hours later. Your studio names and prompts stay on your own device unless you choose to save them to an account. We count anonymous plays (which game, how many players), never who.' },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ code?: string; unlocked?: string }> }) {
  const q = await searchParams;
  const token = readToken((await cookies()).get(UNLOCK_COOKIE)?.value);
  const notice = q.code === 'invalid' ? 'invalid' : q.unlocked === 'all' ? 'all' : null;

  return (
    <>
      <Backdrop />
      <div className="landing">
        <header className="host-header landing-header">
          <Logo />
          <nav className="landing-nav" aria-label="Main">
            <a className="pill-btn hide-sm" href="#games">Games</a>
            <Link className="pill-btn hide-sm" href="/create">Make it yours</Link>
            <Link className="pill-btn" href="/join">Join a game</Link>
          </nav>
        </header>

        <main>
          {notice && <div className="landing-wrap"><UnlockNotice kind={notice} /></div>}

          <section className="hero landing-wrap" aria-labelledby="hero-h">
            <div className="hero-copy">
              <span className="sticker">No app. No sign-up. Just party.</span>
              <h1 id="hero-h">Party games that host themselves.</h1>
              <p className="hero-sub">Print it. Scan it. The TV does the rest.</p>
              <div className="hero-cta">
                <Link className="big-btn" href="/play/roll-and-swap">Try the free demo</Link>
                <a className="big-btn cream sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get the games on Etsy</a>
              </div>
            </div>
            <TvPreview />
          </section>

          <div className="lower">
          <section id="games" className="landing-wrap shelf-sec" aria-labelledby="games-h">
            <h2 id="games-h" className="sec-h">{gameCount} games. One TV. Zero hosting.</h2>
            <ul className="shelf">
              {GAMES.map((g) => {
                const full = isUnlocked(token, g.slug);
                return (
                  <li key={g.slug} className={`cover accent-${g.accent}`}>
                    <div className="cover-art">
                      {g.cover.slice(0, 3).map((c, i) => <span key={c} className={`a${i}`}><Character name={c} mood="still" /></span>)}
                      <span className="cover-badge">{full ? 'UNLOCKED' : 'LIVE'}</span>
                      {g.premium && <span className="cover-new">New</span>}
                    </div>
                    <h3>{g.title}</h3>
                    <p>{g.tagline}</p>
                    <small>{g.players} · {PHONES[g.phones]}</small>
                    <div className="cover-cta">
                      <Link className="big-btn sm" href={`/play/${g.slug}`}>{full ? 'Play' : 'Play demo'}</Link>
                      {!full && <a className="cover-etsy" href={ETSY_SHOP_URL} target="_blank" rel="noopener">On Etsy</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="landing-wrap how" aria-labelledby="how-h">
            <h2 id="how-h" className="sec-h">How it works</h2>
            <ol className="how-steps">
              <li>
                <svg viewBox="0 0 120 100" aria-hidden="true"><rect x="22" y="10" width="76" height="84" rx="8" fill="#fff8f0" /><rect x="34" y="24" width="52" height="8" rx="4" fill="#ff4f2e" /><rect x="42" y="44" width="36" height="36" rx="4" fill="#17120f" /><rect x="47" y="49" width="10" height="10" fill="#fff8f0" /><rect x="63" y="49" width="10" height="10" fill="#fff8f0" /><rect x="47" y="65" width="10" height="10" fill="#fff8f0" /><rect x="64" y="66" width="6" height="6" fill="#fff8f0" /></svg>
                <b>Print</b><p>Print the PDF from our Etsy shop. Every game has a QR code on it.</p>
              </li>
              <li>
                <svg viewBox="0 0 120 100" aria-hidden="true"><rect x="36" y="6" width="48" height="88" rx="10" fill="#2d3a7a" /><rect x="41" y="14" width="38" height="66" rx="5" fill="#eef4f6" /><path d="M48 30 v-8 h8 M72 22 h8 v8 M80 64 v8 h-8 M56 72 h-8 v-8" stroke="#ff4f2e" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="60" cy="87" r="3" fill="#eef4f6" /></svg>
                <b>Scan</b><p>Scan it on the TV, or open it on a laptop. The full game unlocks.</p>
              </li>
              <li>
                <svg viewBox="0 0 120 100" aria-hidden="true"><rect x="8" y="12" width="104" height="66" rx="10" fill="#17120f" /><rect x="14" y="18" width="92" height="54" rx="5" fill="#2d3a7a" /><rect x="34" y="30" width="52" height="30" rx="6" fill="#fff8f0" transform="rotate(-4 60 45)" /><rect x="42" y="40" width="36" height="6" rx="3" fill="#ff4f2e" transform="rotate(-4 60 45)" /><rect x="52" y="78" width="16" height="10" fill="#17120f" /><rect x="38" y="86" width="44" height="6" rx="3" fill="#17120f" /><circle cx="24" cy="28" r="2.5" fill="#ffd465" /><circle cx="98" cy="62" r="2.5" fill="#ffd465" /></svg>
                <b>Play</b><p>The TV hosts: it reads, times, scores and cheers. Phones join if you like.</p>
              </li>
            </ol>
          </section>

          <section className="landing-wrap studio-promo" aria-labelledby="promo-h">
            <div className="promo-card">
              <div>
                <span className="sticker">New</span>
                <h2 id="promo-h">Make it yours</h2>
                <p>Add your family’s names and inside jokes to Trivia, Most Likely To and This or That. Print them in our style, and crown the winners with certificates to share.</p>
                <Link className="big-btn sm pine" href="/create">Open the studio</Link>
              </div>
              <div className="promo-art" aria-hidden="true">
                <Character name="gingerbread" mood="idle" /><Character name="star" mood="idle" /><Character name="gift" mood="idle" />
              </div>
            </div>
          </section>

          <section className="landing-wrap faq" aria-labelledby="faq-h">
            <h2 id="faq-h" className="sec-h">Questions</h2>
            <div className="faq-list">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </section>
          </div>
        </main>

        <footer className="landing-footer">
          <div className="landing-wrap foot-inner">
            <Logo />
            <p className="privacy" id="privacy">
              <b>Privacy:</b> no accounts needed to play, no ads, no tracking cookies. Rooms keep first names only and are deleted after 12 hours.
            </p>
            <nav aria-label="Footer">
              <a href={ETSY_SHOP_URL} target="_blank" rel="noopener">Tiny Traditions on Etsy</a>
              <Link href="/create">Make it yours</Link>
              <Link href="/join">Join a game</Link>
            </nav>
            <small>© {new Date().getFullYear()} Tiny Traditions Inc. Characters and games are our own.</small>
          </div>
        </footer>
      </div>
    </>
  );
}
