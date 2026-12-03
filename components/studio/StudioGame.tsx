'use client';
import Link from 'next/link';
import { StudioShell, StudioCard } from './StudioShell';
import { FamilyEditor } from './FamilyEditor';
import { PromptEditor } from './PromptEditor';
import { CertificateMaker } from './CertificateMaker';
import { AccountSave } from './AccountSave';
import { GAME_BY_SLUG, isEditable, type EditableGame, type GameSlug } from '@/lib/games/registry';
import { useStudio } from '@/lib/studio';


const PROMPT_COPY: Record<EditableGame, { title: string; hint: string }> = {
  'most-likely-to': { title: 'Your prompts', hint: 'Inside jokes welcome. “Who’s most likely to… fall asleep before the pie?”' },
  'this-or-that': { title: 'Your pairs', hint: 'Family debates, settled once and for all. “Grandma’s stuffing or Aunt Jo’s stuffing?”' },
  trivia: { title: 'Your questions', hint: 'Questions only your family can answer. Each needs the right answer and three wrong ones.' },
};

/** /create/[game]: prompts (for the three party games), certificates, saving. */
export function StudioGame({ slug }: { slug: GameSlug }) {
  const g = GAME_BY_SLUG[slug];
  const s = useStudio();
  const editable = isEditable(slug);
  const count = isEditable(slug) ? ({ 'most-likely-to': s.mlt, 'this-or-that': s.tot, trivia: s.trivia }[slug]).length : 0;

  return (
    <StudioShell
      title={<>{g.title}, your way</>}
      lede={editable ? 'Add your own, mix them with ours, print them, and hand out certificates at the end.' : 'Crown tonight’s winners with a certificate they can keep and share.'}
      back={{ href: '/create', label: 'All games' }}
    >
      {isEditable(slug) && (
        <StudioCard id="prompts" title={PROMPT_COPY[slug].title} hint={PROMPT_COPY[slug].hint}>
          <PromptEditor game={slug} />
          <div className="studio-cta">
            <Link className="big-btn sm" href={`/play/${slug}`}>Play with {count ? 'these' : 'ours'}</Link>
            {count > 0 && <Link className="big-btn sm cream" href={`/create/${slug}/print`}>Print the cards</Link>}
          </div>
        </StudioCard>
      )}

      <StudioCard id="family" title="Your family" hint="Enter names once; every game uses them.">
        <FamilyEditor />
      </StudioCard>

      <StudioCard id="certificates" title="Certificates" hint="Saved as a PNG to print, text or post. Each one carries a tiny “made with tiny traditions” mark.">
        <CertificateMaker game={g} />
      </StudioCard>

      <StudioCard id="save" title="Keep it for next year" hint="Optional. You never need an account to play.">
        <AccountSave />
      </StudioCard>
    </StudioShell>
  );
}
