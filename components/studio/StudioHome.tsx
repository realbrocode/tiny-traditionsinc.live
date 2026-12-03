'use client';
import Link from 'next/link';
import { StudioShell, StudioCard } from './StudioShell';
import { FamilyEditor } from './FamilyEditor';
import { AccountSave } from './AccountSave';
import { Character } from '../cast/Character';
import { GAMES, isEditable } from '@/lib/games/registry';
import { useStudio } from '@/lib/studio';

/** /create: family names, then a card per game. */
export function StudioHome() {
  const s = useStudio();
  const mine: Record<string, number> = { 'most-likely-to': s.mlt.length, 'this-or-that': s.tot.length, trivia: s.trivia.length };
  const order = [...GAMES].sort((a, b) => Number(isEditable(b.slug)) - Number(isEditable(a.slug)));

  return (
    <StudioShell
      title={<>Turn our games into<br />your family’s games</>}
      lede="Add your names and inside jokes. Mix them with ours, print them, and crown the winners with certificates."
      back={{ href: '/', label: 'All games' }}
    >
      <StudioCard id="family" title="Your family" hint="Enter names once; every game uses them.">
        <FamilyEditor />
      </StudioCard>

      <section aria-labelledby="games-h" className="studio-games">
        <h2 id="games-h" className="sr-only">Pick a game</h2>
        <ul>
          {order.map((g) => {
            const editable = isEditable(g.slug);
            return (
              <li key={g.slug}>
                <Link href={`/create/${g.slug}`} className={`studio-game accent-${g.accent}`}>
                  <span className="art">{g.cover.slice(0, 2).map((c) => <Character key={c} name={c} mood="still" />)}</span>
                  <b>{g.title}</b>
                  <small>{editable ? (mine[g.slug] ? `${mine[g.slug]} of yours · certificates` : 'Add your own · certificates') : 'Certificates'}</small>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <StudioCard id="save" title="Keep it for next year" hint="Optional. You never need an account to play.">
        <AccountSave />
      </StudioCard>
    </StudioShell>
  );
}
