'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Character } from '../cast/Character';
import { GAME_BY_SLUG, type EditableGame } from '@/lib/games/registry';
import { useStudio } from '@/lib/studio';
import { choicesFor } from '@/lib/games/trivia';
import type { TriviaQuestion } from '@/lib/content';
import type { SvgName } from '@/lib/svg.generated';

type Paper = 'letter' | 'a4';
const PER_PAGE = 8;
const ART: Record<EditableGame, SvgName[]> = {
  'most-likely-to': ['gingerbread', 'cookie', 'reindeer'],
  'this-or-that': ['penguin', 'snowman', 'mitten'],
  trivia: ['star', 'gingerbread', 'elf'],
};

/** Printable cards with the family's own prompts. The browser's print dialog saves the PDF. */
export function PrintSheet({ game }: { game: EditableGame }) {
  const s = useStudio();
  const g = GAME_BY_SLUG[game];
  const [paper, setPaper] = useState<Paper>('letter');
  const [ready, setReady] = useState(false);

  // Europe and most of the world use A4; guess from the browser's language.
  useEffect(() => {
    if (!/^en-(US|CA)|^es-(MX|US)|^fr-CA/.test(navigator.language)) setPaper('a4');
    setReady(true);
  }, []);

  const items: unknown[] = game === 'most-likely-to' ? s.mlt : game === 'this-or-that' ? s.tot : s.trivia;
  const pages = Array.from({ length: Math.ceil(items.length / PER_PAGE) }, (_, i) => items.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const label = s.family ? `${g.title} · ${s.family}` : g.title;

  return (
    <div className={`print-root paper-${paper}`}>
      {/* eslint-disable-next-line react/no-danger */}
      <style dangerouslySetInnerHTML={{ __html: `@page { size: ${paper === 'a4' ? 'A4' : 'letter'} portrait; margin: 0; }` }} />
      <div className="print-bar no-print">
        <Link className="pill-btn" href={`/create/${game}`}>Back to the studio</Link>
        <div className="seg" role="group" aria-label="Paper size">
          <button className={`pill-btn ${paper === 'letter' ? 'on' : ''}`} aria-pressed={paper === 'letter'} onClick={() => setPaper('letter')}>US Letter</button>
          <button className={`pill-btn ${paper === 'a4' ? 'on' : ''}`} aria-pressed={paper === 'a4'} onClick={() => setPaper('a4')}>A4</button>
        </div>
        <button className="big-btn sm" onClick={() => window.print()} disabled={!items.length}>Print or save as PDF</button>
      </div>
      {ready && !items.length && (
        <div className="tt-card print-empty no-print">
          <h1>Nothing to print yet</h1>
          <p>Add a few of your own in the studio, then come back here.</p>
          <Link className="big-btn sm" href={`/create/${game}`}>Open the studio</Link>
        </div>
      )}
      {pages.map((page, p) => (
        <section className="paper" key={p} aria-label={`Page ${p + 1}`}>
          {page.map((it, i) => {
            const n = p * PER_PAGE + i;
            return (
              <article className={`pcard pcard-${game}`} key={n}>
                <header><span className="pc-tag">{label}</span><span className="pc-no">{n + 1}</span></header>
                <span className="pc-art"><Character name={ART[game][n % 3]} mood="still" /></span>
                {game === 'most-likely-to' && <p className="pc-main"><small>Who’s most likely to…</small>{it as string}?</p>}
                {game === 'this-or-that' && (
                  <p className="pc-main tot"><span>{(it as [string, string])[0]}</span><small>or</small><span>{(it as [string, string])[1]}</span></p>
                )}
                {game === 'trivia' && <TriviaFace t={it as TriviaQuestion} n={n} />}
                <footer>made with tiny traditions</footer>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function TriviaFace({ t, n }: { t: TriviaQuestion; n: number }) {
  const { choices, correct } = choicesFor(n + 1, n, t);
  return (
    <div className="pc-trivia">
      <p className="pc-q">{t.q}</p>
      <ol>{choices.map((c, i) => <li key={i}><b>{'ABCD'[i]}</b>{c}</li>)}</ol>
      <p className="pc-answer" aria-label={`Answer: ${'ABCD'[correct]}, ${t.a}`}>Answer: {'ABCD'[correct]}. {t.a}</p>
    </div>
  );
}
