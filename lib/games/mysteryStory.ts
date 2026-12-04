// Murder at the North Pole: story types and a consistency check.
// No content is imported here, so phones can import these types without pulling in the story.
import type { SvgName } from '../svg.generated';

export type Round = 1 | 2 | 3;
export const ROUNDS: Round[] = [1, 2, 3];

export interface MysteryCharacter {
  id: string; name: string; role: string; core: boolean; killer?: true;
  avatar: SvgName; costume: string; teaser: string;       // public
  bio: string; secret: string; hide: string[];            // private
  knows: { about: string; text: string }[];               // private; `about` = character id
  clues: Record<Round, string[]>;                         // private, released per round
}

export interface Exhibit { id: 'A' | 'B' | 'C' | 'D'; round: Round; title: string; text: string; art: SvgName }

export interface Story {
  title: string; setting: string; victim: { name: string; text: string };
  narration: { intro: string; rounds: Record<Round, string> };
  characters: MysteryCharacter[]; exhibits: Exhibit[];
  solution: { killer: 'ginger'; how: string; confession: string; gotAway: string };
}

export interface StoryTeaser {
  title: string; setting: string; victim: Story['victim']; intro: string;
  exhibit: Exhibit;
  sample: Pick<MysteryCharacter, 'id' | 'name' | 'role' | 'avatar' | 'costume' | 'bio' | 'secret' | 'knows'>;
  cast: Pick<MysteryCharacter, 'id' | 'name' | 'role' | 'avatar' | 'teaser'>[];
}

const EXHIBIT_ROUNDS: Record<Exhibit['id'], Round> = { A: 1, B: 2, C: 2, D: 3 };
const CORE = ['holly', 'jack', 'ginger', 'ivy', 'nutmeg', 'dash'];

/** Problems with the story, as short messages. Empty when the story is consistent. */
export function validateStory(s: Story): string[] {
  const out: string[] = [];
  const ids = new Set(s.characters.map((c) => c.id));
  if (ids.size !== s.characters.length) out.push('characters: duplicate ids');
  for (const id of CORE) {
    const c = s.characters.find((x) => x.id === id);
    if (!c) out.push(`core character "${id}" is missing`);
    else if (!c.core) out.push(`${id}: should be core`);
  }
  const killers = s.characters.filter((c) => c.killer);
  if (killers.length !== 1 || killers[0].id !== s.solution.killer) out.push('exactly one killer, matching solution.killer');
  if (killers[0] && !killers[0].core) out.push('the killer must be a core character');
  for (const c of s.characters) {
    for (const k of c.knows) {
      if (k.about === c.id) out.push(`${c.id}.knows: about itself`);
      else if (!ids.has(k.about)) out.push(`${c.id}.knows: unknown character "${k.about}"`);
    }
    for (const r of ROUNDS) if (!c.clues?.[r]?.length && c.core) out.push(`${c.id}.clues: round ${r} is empty`);
    for (const f of ['name', 'role', 'costume', 'teaser', 'bio', 'secret'] as const) if (!c[f]?.trim()) out.push(`${c.id}.${f}: empty`);
  }
  const exIds = s.exhibits.map((e) => e.id).join('');
  if (exIds !== 'ABCD') out.push(`exhibits: expected A, B, C, D in order, got ${exIds}`);
  for (const e of s.exhibits) {
    const want = EXHIBIT_ROUNDS[e.id];
    if (want && e.round !== want) out.push(`exhibit ${e.id}: expected round ${want}, got ${e.round}`);
  }
  for (const r of ROUNDS) if (!s.narration.rounds[r]?.trim()) out.push(`narration: round ${r} is empty`);
  for (const f of ['how', 'confession', 'gotAway'] as const) if (!s.solution[f]?.trim()) out.push(`solution.${f}: empty`);
  return out;
}

/** The free demo must give nothing away. */
export function validateTeaser(t: StoryTeaser): string[] {
  const out: string[] = [];
  const txt = JSON.stringify(t).toLowerCase();
  for (const w of ['killer', 'confess', 'ginger snap did', 'poisoned his mug']) if (txt.includes(w)) out.push(`teaser mentions "${w}"`);
  if (t.exhibit.id !== 'A') out.push('teaser: only Exhibit A');
  if (t.sample.id !== 'snowy') out.push('teaser: the sample dossier must be Snowy Vance');
  if ('clues' in t.sample || 'hide' in t.sample) out.push('teaser: the sample must not carry clues or a hide list');
  return out;
}
