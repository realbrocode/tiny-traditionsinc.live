# Murder at the North Pole Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship "Murder at the North Pole", a live murder mystery party game for a TV and 6–12 phones, as a premium product unlocked with `NOIR-5X2K`, plus its printable PDF kit.

**Architecture:**
- **Same model as Secret Mission.** The TV runs a pure reducer (`lib/games/murderMystery.ts`). It broadcasts a public view and per-phone private views through `useHostRoom({ privateView })`, and phones send intents.
- **Paid story stays out of the public bundle.** The full story is served only to unlocked browsers by an API route (`/api/mystery/story`) and loaded into the host state. The free demo uses a separate, spoiler-free teaser file.

**Tech Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, vitest, Playwright 1.63, Supabase (RPCs and Realtime broadcast), Netlify.

**Spec:** `docs/superpowers/specs/2026-12-04-murder-mystery-design.md`. Read it first; the story, flow, calls and kit contents are defined there.

## Global Constraints

- Slug `murder-mystery`; title "Murder at the North Pole"; product "Christmas Murder Mystery Party Game"; unlock code `NOIR-5X2K`.
- Players: a minimum of 6 to start (`MIN_PLAYERS = 6`), a maximum of 12 cast (`MAX_CAST = 12`). Others watch.
- The killer is always the character `ginger` (Ginger Snap). Which guest plays her is random.
- Caught means `ginger` has strictly the most accusation votes. A tie at the top is "got away".
- `PBOX-2026` (`'*'`) must **not** unlock `murder-mystery`. It must still unlock all 11 existing games.
- Spoiler rule:
  - Before the reveal, no phone receives another character's secret, clues or `hide` list, the killer flag of anyone but themselves, or the confession.
  - The TV view never contains the killer before the reveal.
  - The phone bundle never imports story content.
- The full story must never appear in a public JS bundle or a public table:
  - The `games.content` row for `murder-mystery` holds only the teaser.
  - The story is served only by `/api/mystery/story` to unlocked cookies.
- Text: English only, and no gore.
- Domain: `tinytraditionsinc.fun` only.
- Respect `prefers-reduced-motion` in all new CSS.
- Commit trailer, on every commit:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01WvtDbnVpUGmBtruu2Ch2qz
  ```
- Branch: `claude/charming-mendel-tuhj3k`.

## Review Focus

1. **A phone refreshes or rejoins mid-round.** It must get the same character and every clue released so far. Test: `privateView` depends only on state, and a `players` action that re-adds the same id keeps the character.
2. **The TV page reloads mid-game.** The persisted state, including the loaded story, must restore to the same step, round and opened exhibits. Test: the hydrate round-trip, in Task 2.
3. **A guest joins after casting.** They get the next unused optional character while fewer than 12 are cast; otherwise they watch. Test in Task 2.
4. **A player votes twice, or after voting closed.** The last vote before closing counts, and later votes are ignored. Test in Task 2.
5. **A locked browser calls the story API, or a Party Box cookie unlocks.** The response is 403 and the full story is not returned. Test in Task 3.

---

### Task 1: Story content and its validator

**Files:**
- Create: `lib/games/mysteryStory.ts` (types and `validateStory`, with no content import)
- Create: `content/murder-mystery.json` (the full story; server-only, see Task 3)
- Create: `content/murder-mystery-demo.json` (the teaser)
- Test: `lib/games/mysteryStory.test.ts`

**Interfaces:**
- Produces:

```ts
export type Round = 1 | 2 | 3;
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
  exhibit: Exhibit;                                        // Exhibit A only
  sample: Pick<MysteryCharacter, 'id' | 'name' | 'role' | 'avatar' | 'costume' | 'bio' | 'secret' | 'knows'>;  // Snowy Vance
  cast: Pick<MysteryCharacter, 'id' | 'name' | 'role' | 'avatar' | 'teaser'>[];
}
export function validateStory(s: Story): string[];        // list of problems, empty when valid
export function validateTeaser(t: StoryTeaser): string[];
```

- [ ] **Step 1: Write the failing tests**

```ts
test('the story is valid', () => expect(validateStory(story)).toEqual([]));
test('6 core + 6 optional, ids unique', () => {
  expect(story.characters.filter(c => c.core).map(c => c.id).sort()).toEqual(['dash','ginger','holly','ivy','jack','nutmeg']);
  expect(story.characters).toHaveLength(12);
});
test('exactly one killer, ginger, core', () =>
  expect(story.characters.filter(c => c.killer).map(c => c.id)).toEqual(['ginger']));
test('exhibits A in round 1, B and C in round 2, D in round 3', () =>
  expect(story.exhibits.map(e => `${e.id}${e.round}`)).toEqual(['A1','B2','C2','D3']));
test('validateStory reports a knows[] pointing at an unknown id', () =>
  expect(validateStory({ ...story, characters: story.characters.map(c => c.id === 'holly' ? { ...c, knows: [{ about: 'nobody', text: 'x' }] } : c) })).toContain('holly.knows: unknown character "nobody"'));
test('teaser is spoiler-free', () => {
  expect(validateTeaser(teaser)).toEqual([]);
  const txt = JSON.stringify(teaser).toLowerCase();
  expect(txt).not.toContain('killer'); expect(txt).not.toContain('confess');
  for (const c of story.characters.filter(c => c.id !== 'snowy')) expect(JSON.stringify(teaser)).not.toContain(c.secret);
});
```

`validateStory` must also report:
- a core character missing clues in any round
- an exhibit round mismatch
- a `knows.about` equal to the character's own id

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run lib/games/mysteryStory.test.ts`
Expected: FAIL (the module is not found).

- [ ] **Step 3: Write the types, validators and both JSON files**

Write the story to the spec's "The story (approved)" section and its consistency rule:
- Every Ginger clue chain (the mug, the ledger, the 11:52 ticket, the key log) is discoverable through players' `knows`/`clues`.
- Each red herring (Holly, Jack, Ivy and Dash) gets an innocent explanation released in round 2 or 3.
- Optional characters add colour and red herrings only.
- Ginger's `hide` list tells her which lies to tell.
- `gotAway` is the reveal narration used when the room accuses wrongly.

`avatar` and `art` use existing `SvgName`s from `lib/svg.generated.ts`.

- [ ] **Step 4: Run the tests until they pass**

Run: `npx vitest run lib/games/mysteryStory.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** with the message `feat(mystery): story content and validator`.

---

### Task 2: Game reducer, views and outcome

**Files:**
- Create: `lib/games/murderMystery.ts`
- Test: `lib/games/murderMystery.test.ts` (uses `content/murder-mystery.json` directly)

**Interfaces:**
- Consumes: `Story`, `Round`, `MysteryCharacter` and `Exhibit` from Task 1; `mulberry32` and `shuffle` from `lib/rng`.
- Produces:

```ts
export const MIN_PLAYERS = 6, MAX_CAST = 12;
export type MMStep = 'lobby' | 'cast' | 'intro' | 'round' | 'accuse' | 'reveal' | 'awards';
export interface Suspect { id: string; name: string; avatar: string; character: string | null }  // null = watcher
export interface MMState {
  phase: 'intro' | 'play' | 'end'; step: MMStep; round: 0 | Round;
  story: Story | null; players: Suspect[]; opened: Exhibit['id'][];
  votes: Record<string, { suspect: string; at: number }>;           // voter id -> character id
  awardVotes: { performance: Record<string, string>; dressed: Record<string, string> };  // voter -> player id
  timerEndsAt: number | null; seed: number;
}
export type MMAction =
  | { type: 'start' } | { type: 'load'; story: Story }
  | { type: 'players'; players: { id: string; name: string; avatar: string }[] }
  | { type: 'cast' } | { type: 'reshuffle'; seed: number } | { type: 'reassign'; character: string; to: string }
  | { type: 'next' }                       // cast→intro→round1→round2→round3→accuse
  | { type: 'open'; exhibit: Exhibit['id'] } | { type: 'timer'; endsAt: number | null }
  | { type: 'vote'; voter: string; suspect: string; at: number } | { type: 'closeVoting' }   // accuse→reveal
  | { type: 'awardVote'; voter: string; kind: 'performance' | 'dressed'; target: string }
  | { type: 'awards' } | { type: 'finish' } | { type: 'restart'; seed: number };
export function initMystery(opts?: { seed?: number }): MMState;
export function murderMysteryReducer(st: MMState, a: MMAction): MMState;
export function tally(st: MMState): { character: string; votes: number }[];      // sorted desc
export function outcome(st: MMState): { caught: boolean; accused: string[] };    // accused = top character ids
export function missingCore(st: MMState): string[];                              // core ids with no connected player
export function awardWinners(st: MMState): { detective: string[]; performance: string[]; dressed: string[] };  // player ids
export function publicView(st: MMState): MMView;
export function privateView(st: MMState, playerId: string): MMPrivate | null;
export interface MMView {
  step: MMStep; round: 0 | Round; title: string;
  cast: { player: string; name: string; character: string | null; charName?: string; role?: string; costume?: string; avatar: string }[];
  opened: Pick<Exhibit, 'id' | 'title' | 'text' | 'art'>[];
  voted: string[];                                   // player ids that voted (not whom)
  suspects: { id: string; name: string; role: string; avatar: string }[];   // cast characters, for voting
  result: null | { tally: { character: string; votes: number }[]; caught: boolean; killer: string; killerPlayer: string; confession: string };  // set from 'reveal' on
  winners: null | ReturnType<typeof awardWinners>;   // set at 'awards'
}
export interface MMPrivate {
  character: MysteryCharacter | null;                // own character only, with clues filtered to rounds <= st.round
  killer: boolean; myVote: string | null; myAwardVotes: { performance?: string; dressed?: string };
  caught: boolean | null;                            // only for the killer, from 'reveal' on
}
```

Rules:
- **`players`:**
  - Merges the roster and keeps existing `character`s for known ids.
  - Outside `lobby`, a newcomer gets the next uncast optional character while fewer than `MAX_CAST` are cast, or `null`.
- **`cast`:** needs `story` and at least `MIN_PLAYERS` players. It deals the 6 core characters first, then optional ones in story order, with a seeded shuffle of players.
- **`reassign`:** moves a character to the player `to`. That player's old character becomes unassigned.
- **`next`:** sets `round`. Entering a round clears `timerEndsAt`.
- **`open`:** only for an exhibit of the current or an earlier round.
- **`vote`:** only in `accuse`. Watchers may vote.
- **`awardVote`:** only in `awards`. Voting for yourself is ignored, and so is a watcher target.
- **Detective winners:** voters for `ginger`, ordered by vote `at`.

- [ ] **Step 1: Write the failing tests**

```ts
const six = ['a','b','c','d','e','f'].map(id => ({ id, name: id.toUpperCase(), avatar: 'elf' }));
const cast = (n = 6) => [ { type: 'start' }, { type: 'load', story }, { type: 'players', players: [...six, ...extra(n - 6)] }, { type: 'cast' } ].reduce(R, initMystery({ seed: 7 }));

test('cannot cast with 5 players', ...)                          // step stays 'lobby'
test('6 players get exactly the 6 core characters', ...)
test('exactly one private view says killer, and it is ginger', ...)
test('private views never contain another character\'s secret or clues', ...)  // JSON.stringify(privateView(st, x)) excludes every other character's secret/clue strings
test('publicView never mentions ginger as killer before reveal', ...)          // result === null and JSON has no confession
test('clues release by round', ...)                               // round 1 view has clues[1] only; after next → clues[1]+[2]
test('late joiner gets an optional character; 13th becomes watcher', ...)
test('rejoin keeps the same character', ...)                     // players action re-adding 'a' keeps a's character
test('reassign moves a dossier', ...)
test('missingCore lists core characters whose player left', ...)
test('last vote counts; votes after close are ignored', ...)
test('ginger strictly most votes → caught; tie at top → got away', ...)
test('awards: self-votes ignored; detective = ginger voters by time', ...)
test('hydrate round-trip restores step, round, opened, story', ...)  // JSON.parse(JSON.stringify(st)) through withHydrate(reducer)
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run lib/games/murderMystery.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `lib/games/murderMystery.ts`** in the style of `lib/games/secretMission.ts`: pure functions, no React and no content import.

- [ ] **Step 4: Run them until they pass**

Run: `npx vitest run lib/games/murderMystery.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** with the message `feat(mystery): game reducer and views`.

---

### Task 3: Premium unlock, code, protected story API, registry and seed

**Files:**
- Modify: `lib/games/registry.ts`:
  - add `'murder-mystery'` to `GameSlug`
  - add `premium?: true` to `GameMeta`
  - add a new entry, with `premium: true`, `phones: 'best'`, `players: '6–12 players'`, `demo: { limit: 1, unit: 'round' }`, host `'nutmeg'`, accent `'tomato'`, and covers chosen from existing `SvgName`s
  - add `export function inBox(slug: GameSlug): boolean`
- Modify: `lib/server/unlock.ts`: add `'NOIR-5X2K': 'murder-mystery'` to `FALLBACK_CODES`, and change `isUnlocked(set, slug)` to `set.has(slug) || (set.has('*') && inBox(slug))`.
- Modify: `lib/useUnlock.ts`: replace both `unlocks.includes('*')` checks with `(unlocks.includes('*') && inBox(slug))`.
- Create: `lib/server/mystery.ts`. It starts with `import 'server-only'` and exports `loadStory(): Story`, which imports `content/murder-mystery.json`.
- Create: `app/api/mystery/story/route.ts`:
  - `GET` reads the unlock cookie and returns `{ story }` when `isUnlocked(set, 'murder-mystery')`.
  - Otherwise it returns 403 `{ error: 'locked' }`.
  - It sets `Cache-Control: private, no-store`.
- Modify: `scripts/gen-seed.mjs`:
  - expect 12 games
  - add the code `NOIR-5X2K`
  - for `murder-mystery`, seed `content/murder-mystery-demo.json` (the teaser), never the full story
- Regenerate: `supabase/seed.sql`.
- Create: `supabase/migrations/20261204000000_murder_mystery.sql`, which upserts the `games` row (teaser content) and inserts `NOIR-5X2K`.
- Test: `lib/server/unlock.test.ts`, `app/api/mystery/story/route.test.ts`.

**Interfaces:**
- Produces:
  - `inBox(slug)`
  - `GET /api/mystery/story` → `200 { story: Story }` | `403 { error: 'locked' }`
  - `loadStory()`

- [ ] **Step 1: Write the failing tests**

```ts
// unlock.test.ts (mock 'server-only' with vi.mock)
test('Party Box opens Secret Mission but not Murder Mystery', () => {
  const box = new Set(['*'] as const);
  expect(isUnlocked(box, 'secret-mission')).toBe(true);
  expect(isUnlocked(box, 'murder-mystery')).toBe(false);
});
test('NOIR code opens Murder Mystery', async () => expect(await lookupCode('noir5x2k')).toBe('murder-mystery'));  // with Supabase env unset
// route.test.ts
test('locked cookie → 403 and no story', ...)
test('PBOX token → 403', ...)                       // cookie = makeToken(['*'])
test('NOIR token → 200 with 12 characters', ...)   // cookie = makeToken(['murder-mystery'])
test('seed.sql has teaser, not the confession', () => expect(readFileSync('supabase/seed.sql','utf8')).not.toContain(story.solution.confession.slice(0, 40)));
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run lib/server app/api/mystery`
Expected: FAIL

- [ ] **Step 3: Implement the files listed above, then run `npm run gen:seed`.**

- [ ] **Step 4: Run all tests and the typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all PASS. `tsc` will flag the missing `GameHost` and `PlayerApp` entries only if those maps are typed `Record<GameSlug, …>`. If so, add temporary `null` entries; Tasks 4 and 5 replace them.

- [ ] **Step 5: Commit** with the message `feat(mystery): premium unlock, NOIR code, protected story API`.

---

### Task 4: TV host and Noir theme

**Files:**
- Create: `components/games/MurderMysteryHost.tsx` (default export, with props `{ serverUnlocked: boolean }` like `SecretMissionHost`)
- Create: `components/games/MysteryDemo.tsx` (the TV-only teaser preview)
- Create: `app/murder-mystery.css`
- Modify: `components/games/GameHost.tsx`: add `'murder-mystery': dynamic(() => import('./MurderMysteryHost'))`
- Modify: `lib/studio.ts`: add `AWARDS['murder-mystery'] = ['Sharpest Detective', 'Best Performance', 'Best Dressed']`

**Interfaces:**
- Consumes:
  - everything exported by Task 2
  - `GET /api/mystery/story` from Task 3
  - `useHostRoom({ game, view, privateView, onPlayers, onAction })`, `QR` and `PhonesPanel` from `components/room/HostRoom.tsx`
  - `HostShell`, `usePersistedReducer('tt:game:murder-mystery', withHydrate(murderMysteryReducer), init, { version: 1 })`, `say`, `confetti`, and the `lib/audio` cues
- Phone intents handled by `onAction`:
  - `{type:'vote', suspect}` → dispatches `vote` with `at: Date.now()`
  - `{type:'awardVote', kind, target}` → dispatches `awardVote`

Behaviour:
- **When locked** (`!unlocked`), render `MysteryDemo` inside `HostShell`:
  - It fetches `content/murder-mystery-demo.json` through a static import of the teaser only.
  - It shows the intro (with a read-aloud button), Exhibit A with its stamp-open, the cast teasers and Snowy Vance's sample dossier.
  - It ends with the upsell to `ETSY_SHOP_URL` and the redeem box. No room is opened.
- **When unlocked:** on `start`, fetch the story and dispatch `load`. Open the room as soon as `phase === 'play'`.
- **Screen per step:**
  - **Lobby:** QR, code and guest list. "Cast the suspects" is disabled until `MIN_PLAYERS`, with the copy "Need N more".
  - **Cast:** a guest → character table (public fields only), with Reshuffle, a Reassign picker and "Begin the evening".
  - **Intro and rounds:**
    - The narration on a typewriter card, with a "Read aloud" button.
    - Sealed exhibit cards for the round; tapping one dispatches `open` and plays the stamp animation.
    - An optional timer (30 min default), a "Next round" button, and a `missingCore` warning banner with a Reassign shortcut.
  - **Accuse:** the suspect grid, the "N of M voted" count, and "Close the vote".
  - **Reveal:**
    - The tally counts up.
    - Then the confession is read aloud: `confession` when `caught`, otherwise `gotAway`, prefixed with "The room accused …".
    - Then "The killer was Ginger Snap, played by \<guest\>".
  - **Awards:** "Show the awards" → the end overlay with the three winners and confetti.
- **Words:** never render the word "killer" or the confession before `step === 'reveal'`.
- **`app/murder-mystery.css`:** the spec's "Noir at the North Pole" look.
  - Root class `.mm-noir`.
  - Tokens: ink `#0E0D0C`, paper `#EFE6D2`, red `#9E1B1B`, gold `#D9A441`.
  - A typewriter stack: `"Courier Prime", "Courier New", ui-monospace, monospace` (bundle Courier Prime as a local woff2 in `app/fonts/` like the other faces, or fall back to Courier New).
  - Stamp, spotlight vignette and snow, all disabled under `prefers-reduced-motion`.

- [ ] **Step 1: Write the host files and register the component.**
- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Visual check.**
  - Run `npm run build && npm run start -- -p 3300`.
  - Open `/play/murder-mystery` locked, which shows the demo.
  - Visit `/r/NOIR-5X2K` and click through lobby → cast with 6 local players (use the `TT_LOCAL_ROOMS=1` build as in `e2e/party.spec.ts`).
  - Screenshot each step at 1440×900 and fix any overflow.
- [ ] **Step 4: Commit** with the message `feat(mystery): TV host, demo preview, noir theme`.

---

### Task 5: Phone dossier

**Files:**
- Create: `components/phone/MurderMysteryPhone.tsx` (default export, `PhoneProps<MMView, MMPrivate>`)
- Modify: `components/phone/PlayerApp.tsx`: add `'murder-mystery': dynamic(() => import('./MurderMysteryPhone'))`

**Interfaces:**
- Consumes: the `MMView` and `MMPrivate` types from Task 2, as **type-only imports**: `import type { … } from '@/lib/games/murderMystery'`. Nothing from `content/`.

Behaviour:
- **Before casting:** "Waiting for the host to cast the suspects…".
- **Dossier tabs:**
  - **Me:** name, role, bio and costume.
  - **My secret:** the secret, plus the `hide` list as "What you must hide".
  - **What I know.**
  - **Clues:** grouped by round, with the newest marked "New".
- **Killer:** if `priv.killer`, the Me tab opens with a red stamped banner: "You are the killer. Nobody else knows. Lie well." No other phone ever shows the word.
- **"Hide" toggle:** blanks the dossier, as in `SecretMissionPhone`.
- **Accuse:** a suspect list (excluding nothing), tap to choose, and the copy "Change your mind any time until the host closes the vote."
- **Reveal:** for the killer, "Caught!" or "You got away with it". For everyone else, "Eyes on the TV".
- **Awards:** two pickers, Best Performance and Best Dressed, that list the other cast players.
- **Watchers** (`priv.character === null` after casting): "You're a witness tonight", with voting only.

- [ ] **Step 1: Write the component and register it.**
- [ ] **Step 2: Check that the phone chunk holds no story text**

Run: `npm run build && grep -rl "Exhibit D\|storeroom key" .next/static/chunks | xargs -r grep -l "MurderMysteryPhone\|mm-dossier"`
Expected: no output. Story text exists only in the server route chunk.

- [ ] **Step 3: Commit** with the message `feat(mystery): phone dossier`.

---

### Task 6: End-to-end test, landing page and README

**Files:**
- Create: `e2e/murder-mystery.spec.ts` (modelled on `e2e/secret-mission.spec.ts`)
- Modify: `app/page.tsx:59`: replace "Ten games. One TV. Zero hosting." with a count from `GAMES.length` written as a word, using a `NUMBER_WORDS` map: "Twelve games. One TV. Zero hosting."
- Modify: the shelf card for `murder-mystery`: a "New" badge, and placement first in the shelf (order the `GAMES` entry first, or sort premium first).
- Modify: `README.md`: the codes table (add `NOIR-5X2K`) and the Party Box note ("unlocks every game except Murder at the North Pole").

- [ ] **Step 1: Write the e2e test**
  - The TV visits `/r/NOIR-5X2K`, then "Start the party".
  - 6 phones join (Ava, Ben, Cleo, Dev, Eli, Fay) → "Cast the suspects".
  - Assert:
    - the 6 phones show 6 different character names
    - exactly one phone contains "You are the killer"
    - before the reveal, `tv.locator('body')` and the other 5 phones never contain "killer" or any other phone's secret text (read each phone's secret from its "My secret" tab)
  - Next → round 1: each phone's Clues tab is non-empty. Next twice: the clues count grows.
  - Accuse: 4 phones vote for Ginger's character and 2 vote for Holly → Close.
  - The TV shows "The killer was Ginger Snap", and the killer's phone shows "Caught!".
  - Awards → the end overlay contains "Sharpest Detective", "Best Performance" and "Best Dressed".
  - A second test: the locked `/play/murder-mystery` shows the demo, an "Exhibit A" card and an Etsy link, and never contains "killer".
  - A third test: after `/r/PBOX-2026`, `/play/murder-mystery` still shows the demo.
- [ ] **Step 2: Run it in local-rooms mode**

Run: `npm run e2e`
Expected: all specs pass (the existing 3 plus the new ones).

- [ ] **Step 3: Run it against real Supabase**

Run:
```bash
set -a; . <scratchpad>/supa.env; set +a; export NODE_USE_ENV_PROXY=1; npm run build && npm run start -- -p 3300 &
E2E_BASE_URL=http://localhost:3300 npx playwright test e2e/murder-mystery.spec.ts --trace off
```
Expected: PASS. Apply the Task 3 migration to Supabase first (Task 8, step 1).

- [ ] **Step 4: Commit** with the message `test(mystery): e2e with TV and 6 phones; landing and README`.

---

### Task 7: Printable PDF kit

**Files:**
- Create: `kit/murder-mystery/kit.html` (the print layout, Noir theme, CSS `@page` sizes)
- Create: `scripts/make-kit.mjs`. It renders the kit with Playwright to `kit/out/murder-mystery-letter.pdf` and `kit/out/murder-mystery-a4.pdf`. It takes the `--letter` and `--a4` page formats, and draws the QR code for `https://tinytraditionsinc.fun/r/NOIR-5X2K` with the same QR library `components/room/HostRoom.tsx` uses.
- Modify: `package.json`: `"kit": "node scripts/make-kit.mjs"`
- Modify: `.gitignore`: add `kit/out/`

The kit's **contents, in order, exactly as in the spec's "Printable kit" section**:
1. Cover and quick start
2. Host guide (no solution)
3. 12 invitations (public fields only)
4. 12 name tags
5. Exhibits A–D
6. Menu card
7. Detective notes grid
8. 3 award certificates

The data is read from `content/murder-mystery.json`, **public fields only**: `name`, `role`, `teaser`, `costume`, and the exhibits.

- [ ] **Step 1: Build the kit and render both PDFs**

Run: `npm run kit`
Expected: two PDFs. The script also asserts that no `secret`, `clues`, `hide`, `confession` or `gotAway` string appears in the rendered HTML, and exits non-zero if one does.
- [ ] **Step 2: Inspect the pages**
  - Rasterize pages 1, 3, 7 and 9 of the Letter PDF (`pdftoppm -r 60`).
  - Check them visually: margins inside the printable area, and no clipped text.
- [ ] **Step 3: Commit** with the message `feat(mystery): printable PDF kit`.

---

### Task 8: Ship

- [ ] **Step 1: Apply the migration** `supabase/migrations/20261204000000_murder_mystery.sql` through the Supabase MCP (`apply_migration`). Verify that `select tt_lookup_code('NOIR-5X2K')` returns `murder-mystery`, and that `select content ? 'solution' from games where slug='murder-mystery'` returns `false`.
- [ ] **Step 2: Run the checks**

Run: `npx vitest run && npx tsc --noEmit && npm run e2e`
Expected: all PASS.

- [ ] **Step 3: Push and open the PR**
  - Push the branch and open a draft PR.
  - Subscribe to PR activity.
  - Ask the owner to confirm the merge. The merge deploys to Netlify.
- [ ] **Step 4: Verify on the live site, after the deploy**
  - `/r/NOIR-5X2K` opens the game on TV and phone sizes.
  - A 6-phone run on `https://tinytraditionsinc.fun` reaches the reveal.
  - `/r/PBOX-2026` does not unlock it.
  - Take the screenshots (lobby, a round with an opened exhibit, a phone dossier, the reveal, the awards) and send them along with the PDFs.
- [ ] **Step 5: Write marketing copy**
  - Add the Murder Mystery listing (title, 13 tags, description) and an Instagram caption to the listing kit artifact.
  - Make one 1080×1350 Instagram post PNG with the existing `ig/make.cjs` approach.
