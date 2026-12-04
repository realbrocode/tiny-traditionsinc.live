'use client';
// The free, TV-only preview of Murder at the North Pole. It imports only the spoiler-free teaser.
import { useState } from 'react';
import teaserJson from '@/content/murder-mystery-demo.json';
import type { StoryTeaser } from '@/lib/games/mysteryStory';
import { ETSY_SHOP_URL, type GameMeta } from '@/lib/games/registry';
import { UnlockForm } from '../host/UnlockForm';
import type { SvgName } from '@/lib/svg.generated';
import { Character } from '../cast/Character';
import { say } from '@/lib/speech';
import { thump } from '@/lib/audio';

const teaser = teaserJson as unknown as StoryTeaser;

export function ExhibitCard({ id, title, text, art, open, onOpen, stampKey }: {
  id: string; title: string; text?: string; art: SvgName; open: boolean; onOpen?: () => void; stampKey?: number | string;
}) {
  if (!open) {
    return (
      <button className="mm-exhibit sealed" onClick={onOpen} disabled={!onOpen} aria-label={`Open Exhibit ${id}`}>
        <span className="mm-label">Evidence · sealed</span>
        <b className="mm-exhibit-id">Exhibit {id}</b>
        <span className="mm-seal" aria-hidden="true">{id}</span>
        {onOpen && <span className="mm-tap">Tap to open</span>}
      </button>
    );
  }
  return (
    <article className="mm-exhibit open" key={stampKey}>
      <span className="mm-stamp" aria-hidden="true">Exhibit {id}</span>
      <span className="av"><Character name={art} mood="still" /></span>
      <div>
        <span className="mm-label">Exhibit {id}</span>
        <h3>{title}</h3>
        <p className="mm-type">{text}</p>
      </div>
    </article>
  );
}

const PAGES = ['intro', 'exhibit', 'cast', 'sample', 'end'] as const;

export default function MysteryDemo({ game, onRedeem }: {
  game: GameMeta; onRedeem: (code: string) => Promise<{ ok: boolean; error?: string; forThisGame?: boolean }>;
}) {
  const [page, setPage] = useState(0);
  const [opened, setOpened] = useState(false);
  const p = PAGES[page];
  const s = teaser.sample;
  return (
    <div className="mm-stage mm-noir">
      <div className="mm-demo">
        {p === 'intro' && (
          <section className="mm-paper mm-narration pop">
            <span className="mm-label">Free preview · {teaser.title}</span>
            <h2>{teaser.victim.name} is dead.</h2>
            <p className="mm-type">{teaser.intro}</p>
            <button className="pill-btn" onClick={() => say(teaser.intro, { force: true, interrupt: true, rate: 0.95 })}>Read aloud</button>
          </section>
        )}
        {p === 'exhibit' && (
          <div className="mm-demo-ex">
            <p className="mm-hint">In the game, the TV hands out evidence round by round. Here is the first piece.</p>
            <ExhibitCard {...teaser.exhibit} open={opened} onOpen={() => { thump(); setOpened(true); }} />
          </div>
        )}
        {p === 'cast' && (
          <section className="mm-paper">
            <span className="mm-label">The suspects · 6 to 12 guests</span>
            <h2>Everyone here had a reason.</h2>
            <ul className="mm-cast-grid">
              {teaser.cast.map((c) => (
                <li key={c.id}>
                  <span className="av"><Character name={c.avatar} mood="still" /></span>
                  <b>{c.name}</b><small>{c.role}</small>
                  <span className="mm-teaser">{c.teaser}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {p === 'sample' && (
          <section className="mm-paper mm-dossier-sample pop">
            <span className="mm-stamp" aria-hidden="true">Confidential</span>
            <span className="mm-label">A sample dossier, as it appears on a guest’s phone</span>
            <div className="mm-who">
              <span className="av"><Character name={s.avatar} mood="still" /></span>
              <div><h2>{s.name}</h2><p>{s.role}</p></div>
            </div>
            <p className="mm-type"><b>Wear:</b> {s.costume}</p>
            <p className="mm-type">{s.bio}</p>
            <p className="mm-type mm-secret"><b>Your secret:</b> {s.secret}</p>
            <ul className="mm-knows">{s.knows.map((k) => <li key={k.about} className="mm-type">{k.text}</li>)}</ul>
          </section>
        )}
        {p === 'end' && (
          <section className="mm-paper mm-upsell pop">
            <span className="mm-label">End of the preview</span>
            <h2>Who poisoned {teaser.victim.name}?</h2>
            <p>The full game has 12 secret dossiers on the guests’ phones, three rounds of clues, four exhibits, a vote and a dramatic reveal. Get the kit on Etsy, then enter the code from your PDF.</p>
            <a className="big-btn sm" href={ETSY_SHOP_URL} target="_blank" rel="noopener">Get it on Etsy</a>
            <div className="mm-redeem"><UnlockForm game={game} onRedeem={onRedeem} onDone={() => {}} /></div>
          </section>
        )}
        <nav className="mm-row mm-demo-nav" aria-label="Preview">
          <button className="pill-btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Back</button>
          <span className="mm-dots" aria-hidden="true">{PAGES.map((x, i) => <i key={x} className={i === page ? 'on' : ''} />)}</span>
          <button className="big-btn sm" disabled={page === PAGES.length - 1} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      </div>
    </div>
  );
}
