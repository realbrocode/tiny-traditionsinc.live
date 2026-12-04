# Murder at the North Pole: design

Status: story approved by the owner on 2026-12-04. This document covers the build.

## Intent and the why

Tiny Traditions sells printable Christmas party games on Etsy. Each PDF comes with a QR code that opens a live version at https://tinytraditionsinc.fun: the TV hosts and the guests play on their phones.

The owner wants a new, distinctive product that sells well this season. Murder mystery party kits are a large, higher-priced category on Etsy, and every competitor kit is a static PDF. Ours is live:
- The TV narrates and reveals evidence.
- Each guest's phone holds their private character and clues.
- Guests vote on their phones, and the TV stages the reveal.
- Because nobody needs to know the answer in advance, the host can play too.

This is the headline selling point.

It must ship in time for mid-December dinner parties. Success means a working, unlockable game on the live site, a printable kit for the Etsy listing, and a demo that sells it.

## Goals

- A new game, `murder-mystery` ("Murder at the North Pole"), playable with a TV and 6 to 12 phones over a 2–3 hour evening.
- Private character dossiers on each phone, released round by round, with no spoilers on the TV or on other phones.
- TV narration, evidence "Exhibits", phone voting, a dramatic reveal and awards.
- An unlock code, a free demo with an upsell, a shelf card on the landing page, and Etsy and Instagram copy.
- The printable kit (see "Open question for the owner" for who makes it).

## Non-goals

- A family-friendly version ("Who Stole Christmas?"): later, on the same engine.
- Multiple stories or a story editor.
- Recorded voice or music files. Use the existing speech synthesis and synthesized sound effects.
- Player accounts, or saving a game across days. The room lasts one evening, as the other games do.

## Anti-goals

These would be failures even if the game works:
- **Spoilers.** No phone may receive another character's secrets, the killer's identity or the solution before the reveal. Phones receive only their own private view plus the public view. The phone bundle must not contain the story content.
- **Making the host know the answer.** The host flow must never show the solution before the reveal.
- **Gore or adult content.** It is a classic "poisoned eggnog" mystery, and must be safe for office parties.
- **Fragile with real crowds.** Late joiners, refreshed phones and dropped connections must recover, as they do in Secret Mission (rejoin by name, private view resent).

## Constraints

- **Stack:** Next.js 16, React 19, TypeScript, Supabase Realtime and RPCs, Netlify. The game follows the existing host-authoritative pattern:
  - The TV runs a pure reducer.
  - It broadcasts a public view and per-phone private views, through `useHostRoom({ privateView })` in `components/room/HostRoom.tsx`.
  - Phone actions are acknowledged by the TV, retried until acknowledged, and deduplicated (added in Update 2).
- **Domain:** use only `tinytraditionsinc.fun`.
- **Supabase free-plan Realtime limits:** keep the message volume similar to Secret Mission's.
- **Language:** English for all story and UI text. Most buyers are in the US and UK.
- **Players:** a minimum of 6, because the six core characters hold the killer and every clue needed to solve the case. The maximum is 12. A Secret Mission room allows 30 joins, so 12 seats fit, and extra joiners can watch.

## Approaches considered

1. **Reuse the room engine with a host reducer and private views (chosen).** This is the Secret Mission architecture, which is proven against real Supabase with 6 phones. Most of the work is content and UI, not infrastructure.
2. **Static per-character pages with no realtime.** Each guest would open a link to their character, and the TV would be a slideshow. This is simpler, but it loses voting, round-gated clues and late-join recovery, which are the things that set the product apart from PDF kits.
3. **A separate app.** This would duplicate unlocking, rooms and branding for no gain.

## The story (approved)

- **Setting:** Christmas Eve, 1947, at the Silver Bell Lounge, a swanky North Pole jazz club hosting its annual "Toast to the Season".
- **Victim:** Tinsel Malone, the club's owner, a charming crook who knew everyone's secrets. He is found dead at midnight from poisoned eggnog.
- **Core characters** (always cast; they hold the solution):
  - Holly Lightfoot, the star singer. Malone was about to fire her.
  - Jack Frost, the ice-delivery king. Malone owed him money.
  - Ginger Snap, the bookkeeper. **The killer.** Malone found out she was skimming money to pay for her sick sister's treatment.
  - Ivy Malone, his wife, who inherits everything.
  - Nutmeg Noel, the head bartender, who made the eggnog.
  - Dash Comet, a former sleigh racer whose race Malone fixed.
- **Optional characters** (they add red herrings; the case is solvable without them): Candy Kane (rival club owner), Snowy Vance (gossip columnist), Professor Pinecone (toy inventor), Sugarplum Sally (photographer), Blitz Donner (security chief), Carol Belle (radio host).
- **Exhibits:**
  - **A:** Poison was found only in Malone's silver bell mug, not in the punch bowl. This clears the bartender.
  - **B:** A torn ledger page with two sets of numbers.
  - **C:** A coat-check ticket stamped 11:52, although Ginger claims she left at 11:30.
  - **D:** The storeroom key log. The poison came from the storeroom, and only the bookkeeper holds that key.
- **Red herrings:** Holly's argument, Jack's debt, Ivy's inheritance and Dash's threatening note.
- **Flow:** Intro, then Round 1 "The Body" (Exhibit A), Round 2 "The Ledger" (Exhibits B and C), Round 3 "Midnight" (Exhibit D), the Accusation vote, the Reveal (Ginger's confession), and the Awards (Sharpest Detective, Best Performance, Best Dressed).

The full text is written as part of the build:
- Character bios, secrets, "what I know about others", per-round clues, "what to hide or lie about", and costume ideas.
- Narration for each round.
- The exhibit texts.
- The confession.

It must stay consistent with the solution above. Every clue that points to Ginger must be findable by players' conversation. Each red herring must have an innocent explanation that comes out in Round 2 or 3.

## How it works

### Content

`content/murder-mystery.json` holds:
- the setting
- the victim
- characters, each with: `id`, `name`, `role`, `core`, `costume`, `bio`, `secret`, `knows[]`, `clues` by round 1–3, `hide`, and `killer` (true for Ginger only)
- exhibits, each with: `id`, `round`, `title`, `text`, `art`
- narration for intro and rounds 1–3
- the solution: killer, how, and the confession text

It is loaded by the host only, as the other games' content is through `lib/content.ts`, and must not be imported by any phone component.

### State machine

`lib/games/murderMystery.ts` is a pure reducer with unit tests, in the style of `lib/games/secretMission.ts`.

**Steps:** `lobby`, `cast`, `intro`, `round` (1–3), `accuse`, `reveal`, `awards`, `end`, and `demo`.

- **Lobby:**
  - The TV shows the join QR, the room code and the joined guests.
  - **Start** is enabled only at 6 or more players.
  - The host can join from their own phone like anyone else, and is then simply a player.
- **Cast:**
  - Characters are auto-assigned: all 6 core characters first, then optional ones, up to the player count.
  - The assignment is random, so the host can't steer it. The TV never shows who is the killer.
  - The TV shows "guest → character" only (name, role and costume line), which is public information.
  - **Reshuffle** re-deals.
  - The killer's identity is fixed by the story (Ginger Snap), but who plays Ginger is random.
- **Rounds:**
  - The TV shows that round's narration (read aloud on a tap) and a sealed exhibit card that the host taps to open with a stamp animation.
  - Each phone unlocks its own new clues for the round.
  - The host advances when the room is ready. An optional round timer defaults to 30 minutes, shows on the TV and does not auto-advance.
- **Accuse:**
  - Each phone votes for one suspect, and may vote for themselves.
  - The TV shows who has voted, but not for whom.
  - The host closes voting once everyone has voted, or at any time.
- **Reveal:**
  - The TV shows the vote tally as a dramatic count-up.
  - Then the narrated confession, then "The killer was … Ginger Snap, played by \<guest\>".
  - The killer's phone shows a "You got away with it" or "Caught!" screen.
- **Awards:**
  - Sharpest Detective goes to the players who voted correctly, earliest first. Recording each vote's time is enough.
  - Best Performance and Best Dressed are phone votes; a player can't vote for themselves.
  - The end overlay shows the three awards, with the existing confetti.

### Phone (private view)

The phone screen is a character dossier with tabs:
- **Me:** name, role, bio and costume.
- **My secret:** the secret, and what to hide or lie about.
- **What I know:** facts about other characters.
- **Clues:** this round's new clues, plus earlier ones.

The killer's dossier says plainly, from the start: "You are the killer". It also lists their lies.

During Accuse and Awards, the phone shows the voting UI. A "Hide" toggle covers the screen, as in Secret Mission.

### Free demo

The demo plays the Intro and Round 1, including Exhibit A, then stops with an upsell to the Etsy listing. The demo limit unit is "rounds".

### Wiring

- `GameSlug`/registry entry:
  - title "Murder at the North Pole"
  - product "Christmas Murder Mystery Party Game"
  - phones `'best'`
  - players "6–12 players"
  - demo `{ limit: 1, unit: 'round' }`
- Host and phone components registered in `components/games/GameHost.tsx` and `components/phone/PlayerApp.tsx`.
- `AWARDS` entry in `lib/studio.ts` for the certificate studio.
- Unlock code `NOIR-5X2K` in `lib/server/unlock.ts`, `scripts/gen-seed.mjs`, `supabase/seed.sql` and the live `unlock_codes` and `games` tables.
- A shelf card on the landing page, marked "New". The "Ten games" headline must reflect the real game count.
- `e2e/murder-mystery.spec.ts`, in the style of `e2e/secret-mission.spec.ts`, with a TV and 6 phones. It must check:
  - Each phone gets a different character.
  - Exactly one phone is told it is the killer.
  - No other phone, and not the TV, ever contains another character's secret or the word "killer" before the reveal.
  - Round clues unlock.
  - Voting and the reveal work.
  - The awards appear.

### Look: "Noir at the North Pole"

`app/murder-mystery.css` holds:
- **Colors:** near-black, deep red and candlelight gold.
- **Type:** a typewriter face for dossiers and exhibits; the existing display face for headlines.
- **Exhibits:** cards with an "EXHIBIT A" rubber stamp.
- **Atmosphere:** a soft spotlight vignette and light snow.

The look must be clearly distinct from the cute village style, but keep the Tiny Traditions header and brand. It must respect `prefers-reduced-motion`.

## Left to the builder

- Exact wording of all story text, within the approved story and the consistency rule.
- Layout details, animations and the sound cues chosen from the existing `lib/audio`.
- Exhibit artwork, drawn as SVG in the house style.
- The round timer UI.

## Calls made after the builder check

These are my calls, open to the owner's correction.

- **The free demo never spoils the solution.**
  - It is a TV-only preview that needs no phones and no casting.
  - It shows the intro narration and Exhibit A.
  - It shows one sample dossier for an optional, innocent character, Snowy Vance.
  - It then stops with the upsell.
  - The killer flag, other secrets and later exhibits are never in the demo state.
- **Players who drop out or join late:**
  - The host can hand any character to another phone with **Reassign**, which moves the private dossier to the new phone.
  - A player who joins after casting gets the next unused optional character if fewer than 12 are cast; otherwise they watch.
  - Watchers vote in the Accusation and can win Sharpest Detective. They can't win Best Performance or Best Dressed.
  - If a core character has no phone, the host is warned on the TV before the next round and asked to reassign.
- **Caught or got away:**
  - **Caught** means Ginger has strictly the most accusation votes. A tie at the top counts as **got away**.
  - The reveal narration has both branches: "The room accused X…" and then the truth.
- **Etsy links:** the upsell links to the shop URL until the listing exists, and is then switched to the listing.
- **Production:**
  - The unlock code and the `games` row are added through a migration and the seed. They are applied to the live Supabase project through the Supabase MCP.
  - The deploy is the merge of the PR to `main`. The owner confirms the merge.
- **Marketing:** "a demo that sells it" means the in-app demo. Etsy copy and Instagram posts follow the build, as for Update 2. No video.
- **If time gets short, cut in this order:**
  1. Optional exhibit animations.
  2. The round timer.
  3. Exhibit art: plain stamped cards instead of illustrations.
  4. Never cut the story, private dossiers, voting, reveal, unlock or the e2e test.

## Owner's answers

### Printable kit: we make it

The kit is one print-ready PDF, added to the Etsy listing.

- **Format:**
  - Generated from HTML in the Noir theme and rendered to PDF with Playwright.
  - A US Letter version, plus an A4 file for UK and EU buyers.
  - The source lives in the repo, so it can be regenerated.
- **Contents:**
  1. **Cover and quick start:** the QR code to `/r/NOIR-5X2K`, the code itself, and "what you need" (a TV or laptop, and one phone per guest).
  2. **Host guide:** planning timeline, how many players, the room setup and the evening's flow. It contains **no solution**: the TV reveals it.
  3. **Invitations, 12:** one per character, with name, role, a one-line teaser and a costume idea. They hold only public information and can be emailed or printed.
  4. **Name tags, 12.**
  5. **Evidence cards (Exhibits A–D):** printable props to lay out when the TV opens each one. They hold the same public text as the TV.
  6. **"Silver Bell Lounge" menu card:** themed drink and food names, made up.
  7. **Detective notes sheet:** a suspect grid for guests to scribble on.
  8. **Award certificates:** Sharpest Detective, Best Performance and Best Dressed.
- **Never printed:** character secrets, clues, the killer flag or the confession. Those exist only on phones and on the TV.
- **Players need a phone.** Every player needs a phone; this is stated on the listing and in the quick start. Paper dossiers are not offered, because they would let the host see the solution.

### Party Box: excluded

`PBOX-2026` does **not** unlock Murder at the North Pole. It is a separate, premium product.

To do this, `'*'` stops meaning "every slug" and means "every slug except the premium ones":
- Add a `premium` flag on the registry entry.
- Check it in `isUnlocked`, in the server unlock lookup, and wherever else `'*'` is expanded.
- The Party Box's existing 11 games behave exactly as before.
- A test covers both rules: PBOX opens Secret Mission, and PBOX does not open Murder Mystery.
- The README's Party Box note is updated.
