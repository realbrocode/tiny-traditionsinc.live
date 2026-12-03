# Tiny Traditions LIVE — Build Handoff

> **For:** the Claude (or developer) building the web platform.
> **Stack:** Next.js (App Router, TypeScript) · Supabase (Postgres, Realtime, Auth, Storage) · Netlify hosting.
> **Owner:** Tiny Traditions (Etsy shop **TinyTraditionsInc**), which sells printable party games.
> **Read this whole file before writing code.** Everything you need is in this folder: brand assets, characters, fonts, all game content as JSON, and a working single-file prototype.

---

## 0. The one-paragraph brief

Etsy is flooded with printable party games, and they all look the same: flat PDFs, a few icons, and nothing happens after you print. **Tiny Traditions LIVE breaks that pattern.** Every printable we sell comes with a QR code. Scanning it opens a **live, animated, host-on-the-TV version of the game**, where **every guest's phone becomes a controller** (Jackbox-style), with no app and no sign-up. Think of it as the Christmas party's game-show host: it rolls the dice, calls the bingo, runs the timer, counts the votes, reads cards out loud, keeps score, and throws confetti. It must feel like a premium, crafted product, not a template and not "AI generic". It is warm, illustrated, a little magical, and dead simple for a tipsy uncle to use.

**Success test:** a non-technical host opens it on a TV in under 30 seconds, the room is laughing within 2 minutes, and someone asks "where did you get this?"

---

## 1. What's in this folder

| Path | What it is |
|---|---|
| `assets/svg/*.svg` | 25 original characters and objects (viewBox 0 0 100 100). **Use these, don't redraw them.** You may compose, animate and recolor within the palette. |
| `assets/fonts/` | LilitaOne (display), Fredoka (UI/body), Unbounded (logo wordmark), Figtree (small print). Self-host them with `next/font/local`. |
| `assets/logo_lockup.png`, `shop_icon_500x500.png` | The brand logo: a tilted tomato dice tile with 2 pips, plus the wordmark "tiny traditions" in lowercase. |
| `content/*.json` | **All game content**, final copy. Seed the database from these. |
| `reference/roll-and-swap-prototype.html` | A working single-file prototype of Roll & Swap LIVE. Open it in a browser. **Match or exceed its look, feel, sounds and animations.** Reuse its ideas: CSS 3D dice, WebAudio sounds, speech synthesis, snow canvas, confetti, night village background. |
| `reference/hero_roll_swap.jpg`, `bingo_page.jpg` | The illustrated art direction used on the printables and Etsy listings. |

---

## 2. Brand system (non-negotiable)

**Name:** Tiny Traditions. Write the wordmark in lowercase as `tiny traditions`. The product name is **"[Game] LIVE"**, e.g. "Roll & Swap LIVE".

**Palette**

| Token | Hex | Use |
|---|---|---|
| `tomato` | `#FF4F2E` | Primary, buttons, Santa |
| `ink` | `#17120F` | Text, pips |
| `butter` | `#FFD465` | Highlights, wild cards, stars |
| `pine` | `#1F5C46` | Trees, secondary |
| `blush` | `#FFE4DC` | Soft panels |
| `cream` | `#FFF8F0` | Cards, paper |
| `night` | `#151C45` → `#2D3A7A` → `#3E4F98` | Christmas night sky gradient (top to bottom) |
| `snow` | `#EEF4F6` / `#C9D8EC` | Snow hills |
| `brown` | `#B06A3B` / `#8A4F28` | Reindeer, gingerbread |
| `mint` | `#7DBE9C` | Accents |

**Type**
- Display: **Lilita One**, with a hard drop shadow: `text-shadow: 0 8px 0 tomato`, in white on night.
- UI and body: **Fredoka** at 500/600/700.
- Never use Inter, Arial or the system default in visible UI.

**Visual language**
- A **night-village scene** is the default backdrop: gradient sky, twinkling stars, a glowing moon, two layers of snow hills, three little houses whose windows glow, trees, falling snow (canvas), and Santa's sleigh flying across now and then. A subtle **film grain** overlay (SVG feTurbulence, opacity about 0.16, overlay blend) gives a printed, crafted feel.
- **Cards** are cream paper with 28px corner radius, a slight -2° tilt, a chunky drop shadow (`0 14px 0 rgba(0,0,0,.18)`), and a character peeking over the top edge.
- **Buttons** are chunky pills with a 3D press: `box-shadow: 0 8px 0 #B8301A`, which drops to `0 2px` on `:active`.
- **Dice** are real CSS 3D cubes, white with ink pips. The 1 is a tomato pip.
- **Signature character style:** two round ink "dice-pip" eyes and blush cheeks. Characters bounce, hop and react.

**The cast** (they live in "the Tiny Village"; give them voice lines):

| Character | SVG | Personality / role |
|---|---|---|
| **Santa** | `santa.svg` | Warm, booming. Hosts Roll & Swap Round 1. |
| **Pepper** (penguin) | `penguin.svg` | Fast, cheeky, loves chaos. Round 2 and timers. |
| **Nutmeg** (gingerbread) | `gingerbread.svg` | Dramatic. Final rounds and results. |
| **Juniper** (elf) | `elf.svg` | Mischief-maker. Wild cards and twists. |
| **Flurry** (snowman) | `snowman.svg` | Calm. Welcomes everyone, hosts the end screens. |
| **Comet** (reindeer) | `reindeer.svg` | Speedy. Countdown host. |

> ⚠️ **IP rules.** No Rudolph: our reindeer has a **brown nose**, never red. Do not use the names Grinch, Frosty, Elf on the Shelf, Family Feud, Jeopardy, Minute to Win It, Pictionary or Taboo, nor any Disney or movie characters. Call the survey game "Christmas Face-Off" or "Survey Showdown".

**Motion:** springy easing `cubic-bezier(.3,1.6,.5,1)`. Durations: 150ms for taps, 500–700ms for reveals, 1.5s for the dice roll. Honor `prefers-reduced-motion`.

**Sound:** all sound is synthesized with WebAudio (see the prototype): dice rattle, sleigh-bell chimes, a timer tick, a "ding" for correct answers and a soft "boop" for wrong ones. It is on by default with a visible mute button. Add optional **read-aloud** using `speechSynthesis`, with a toggle button.

---

## 3. Product architecture

### 3.1 Roles and screens
- **Host screen** (`/play/[game]`): the TV or laptop. It shows the big animated game. It is the only device that needs to be good-looking at a distance (minimum 28px text at 1080p).
- **Player screen** (`/join/[roomCode]`): each guest's phone. They join by scanning the QR shown on the host screen or by typing a 4-letter room code. Players pick a name and an avatar (one of the cast) with no sign-up, then vote, buzz, answer, roll (when it's their turn) and see their score.
- **Solo mode:** every game must also work **with no phones at all**: one device, passed around or driven by the host. Many families will play this way. This is the default; phones are an upgrade ("Add phones").

### 3.2 Access model (how Etsy buyers get in)
- Etsy sells the **same PDF to every buyer**. Each product's PDF contains a QR code and a **product unlock code**, e.g. `ROLL-7Q4K`.
- The QR opens `https://<site>/r/<CODE>`, which validates the code, stores the unlock in `localStorage` and a cookie, and redirects to `/play/<game>`.
- **The Christmas Party Box** code unlocks all games.
- Every game has a **free demo** that is fully playable but limited: for example, Bingo calls only 10 items and Trivia has only 5 questions. It ends with a soft upsell to the Etsy listing. The demo is our marketing.
- Keep it frictionless. No accounts for buyers. Optional host login (Supabase magic link) only to save custom content (section 5).

**Product codes to seed** (the PDFs will print these exact values):

| Game slug | Code | Etsy product |
|---|---|---|
| `roll-and-swap` | `ROLL-7Q4K` | Roll & Swap gift exchange |
| `bingo` | `BNGO-3M8T` | Christmas Bingo (30 cards) |
| `trivia` | `TRIV-9K2D` | Christmas Trivia (40 Q) |
| `charades` | `CHAR-5W7P` | Christmas Charades |
| `most-likely-to` | `MOST-2H6R` | Who's Most Likely To |
| `this-or-that` | `THAT-8N4C` | This or That |
| `three-in-five` | `FIVE-4J9X` | Three in Five |
| `minute-challenges` | `MINU-6B3V` | 60 Second Challenges |
| `left-right` | `LEFT-1Z5Q` | Left Right Game |
| `treasure-hunt` | `HUNT-7F2L` | Treasure Hunt |
| `*` (all) | `PBOX-2026` | Christmas Party Box |

> The PDFs will link to `https://tinytraditions.netlify.app/r/<CODE>`. **Name the Netlify site `tinytraditions`.** If that name is taken, tell the shop owner the actual domain right away so the QR codes can be regenerated. Also support `/r/<CODE>` on any custom domain added later.

### 3.3 Supabase schema (starting point)

```sql
create table games (
  slug text primary key, title text not null, season text default 'christmas',
  content jsonb not null, demo_limits jsonb, is_active boolean default true);

create table unlock_codes (
  code text primary key, game_slug text,  -- null = all games
  etsy_listing_url text, created_at timestamptz default now());

create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,              -- 4 letters, no I/O/0/1
  game_slug text references games(slug),
  state jsonb not null default '{}',      -- authoritative game state
  host_secret text not null,              -- only host can mutate state
  created_at timestamptz default now(), expires_at timestamptz default now() + interval '12 hours');

create table players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  name text not null, avatar text not null, score int default 0,
  joined_at timestamptz default now());

create table events (                      -- votes, buzzes, answers
  id bigserial primary key, room_id uuid references rooms(id) on delete cascade,
  player_id uuid references players(id), type text, payload jsonb, created_at timestamptz default now());

create table custom_content (              -- host-saved personalization
  id uuid primary key default gen_random_uuid(), owner uuid references auth.users,
  game_slug text, title text, content jsonb, created_at timestamptz default now());

create table plays (                       -- privacy-light analytics
  id bigserial primary key, game_slug text, mode text, players int,
  unlocked boolean, duration_s int, created_at timestamptz default now());
```

- **Realtime:** use Supabase Realtime **broadcast channels**, one per room (`room:<code>`), for low-latency game events. Use **presence** for the players list. Persist only important state to `rooms.state` so a refreshed host can resume.
- **Row-level security:** enable it on everything. Players can insert `events` and `players` for a room they joined. Only a request carrying `host_secret` (via a server route or edge function) may update `rooms.state`. Validate unlock codes server-side only.
- Delete expired rooms with a scheduled function.

### 3.4 Next.js structure
```
app/
  page.tsx                  // Landing: "Tiny Traditions LIVE", game shelf, demo buttons, Etsy links
  r/[code]/route.ts         // unlock redirect
  play/[game]/page.tsx      // host screen (client component)
  join/[room]/page.tsx      // player phone screen
  create/[game]/page.tsx    // personalization studio (section 5)
  api/rooms/route.ts        // create room (returns code + host_secret)
  api/rooms/[code]/state/route.ts
components/
  scene/NightVillage.tsx  Snow.tsx  Grain.tsx  Confetti.tsx  Sleigh.tsx
  ui/Card.tsx  BigButton.tsx  Timer.tsx  Dice3D.tsx  QRJoin.tsx  Scoreboard.tsx
  cast/Character.tsx        // renders an SVG with mood: idle | hop | cheer | gasp
lib/ audio.ts  speech.ts  supabase.ts  games/*.ts (pure game logic, unit-tested)
```
- Put game logic in **pure TypeScript reducers** (`(state, action) => state`), shared by host and players. Write unit tests for each game.
- It must be a **PWA**: installable and able to play solo games offline after the first load. Prefetch assets.
- Performance: the host page must load in under 2.5s on 4G, with an LCP target of 1.8s. SVGs are inlined, fonts are preloaded, and there are no heavy libraries. Use Framer Motion only if it's truly needed; CSS is preferred.

---

## 4. The games (host experience)

Every game has: an **intro screen** (title, a 3-step how-to, cast bouncing, "Start the party"), the **game**, an **end screen** (winner podium or "unwrap!" plus confetti), plus a **pause / rules / restart** menu and a **"Add phones" QR panel**.

### 4.1 Roll & Swap LIVE (flagship; copy the prototype, then go beyond it)
- Content comes from `content/roll-and-swap.json`: 3 rounds, 6 rules each, and 8 wild cards.
- **Solo mode:** the ROLL button and space bar roll the 3D die. A rule card pops up with that round's character. Round 2 has a 3:00 timer. A 6 in Round 2 flips a wild card. "Finish" shows "Unwrap your gifts!".
- **With phones:** the host screen shows a **turn order wheel** with player avatars. The current player's phone shows a big ROLL button and gets a haptic buzz (`navigator.vibrate`). The host screen mirrors the roll.
- **Gift tracker (next level):** an optional row of numbered gift boxes on screen. When a rule says "take or steal", the active player taps who or what on their phone, and the gift box animates flying between avatars. At the end it shows who holds which gift.
- Settings: timer length, which rounds to play, wild cards on or off, kids mode (no steals).

### 4.2 Bingo LIVE (caller)
- Content: `content/bingo.json`. Use the 25 SVG icons as **picture bingo** items. Map each word to an SVG and add the missing ones with **new SVGs in the same style**.
- The host screen: **"Draw"** shows a big animated reveal: a ball rolls out of a snow-globe drum, then the icon and word appear, and the word is spoken aloud. Previously called items appear in a grid board, with the latest one highlighted. Auto-draw mode runs every N seconds.
- With phones: each player gets a **unique digital card**, seeded per player, matching the printable 30-card logic. They tap to daub. A **BINGO!** button sends a claim; the host verifies it automatically and plays a fanfare. False claims get a funny "Not yet!" from Pepper.
- The printable cards (Card 01–30) **must match** the LIVE card numbers: the same seeded shuffle algorithm, so a host can "check card 17" on screen. Generate printable-card contents from the same function and expose it as JSON at `/api/bingo/cards`.

### 4.3 Trivia LIVE (game show)
- Content: `content/trivia.json` (40 Q&A). Convert each to **multiple choice**: write 3 plausible wrong answers per question, stored in the DB and human-checked. Two rounds of 20.
- Game-show stage: a big question card, a 20s circular timer, and a reveal with the correct answer glowing. Score podiums with character avatars.
- Phones: tap A/B/C/D. Faster correct answers get more points (1000 → 500). Show a live answer count ("7/9 answered").
- Solo: host mode with "Show answer" and a teams scoreboard (+1/-1 buttons).

### 4.4 Most Likely To LIVE (voting)
- Content: `content/most-likely-to.json`. Each prompt shows; phones vote for a player; the host screen reveals a **bar race** of votes, then a dramatic winner card ("Aunt Sue is MOST likely to... burn the cookies"), with a character reacting.
- Solo: a count-down "3-2-1 point!" screen.

### 4.5 This or That LIVE
- Content: `content/this-or-that.json`. Split the screen THIS (tomato) | THAT (butter). Phones vote; a live tug-of-war bar shows the result. "Minority defends their choice" prompt.

### 4.6 Christmas Charades LIVE
- Content: `content/charades.json`, with 3 difficulty levels worth 1, 2 and 3 points. The **actor's phone** shows the secret prompt; the TV shows only the timer, the level and the team scores. A "Got it / Skip" on the actor's phone. Solo: a full-screen card with a "tilt phone to forehead" mode (device orientation: down = correct, up = pass).

### 4.7 Three in Five LIVE
- Content: `content/three-in-five.json`. A big 5-second countdown with Comet the reindeer running across. Judges (the other phones) vote 👍/👎. Escalating "harder mode" asks for 4 items.

### 4.8 60 Second Challenges LIVE
- Content: `content/minute-challenges.json`. Challenge card with a "You need" list, a 60s timer with dramatic final-10 music, results entry, and a scoreboard. A "lineup builder" lets the host pick challenges.

### 4.9 Left Right LIVE
- Content: `content/left-right.json`. **Animated read-along:** the story scrolls karaoke-style; at each LEFT/RIGHT a giant arrow swooshes across the screen with a sound. Optional auto-read by speech synthesis. Speed control.

### 4.10 Treasure Hunt helper
- Content: `content/treasure-hunt.json`. A parent setup checklist ("Hide clue 2 at the fridge ✓") and a celebratory "You found it!" screen.

---

## 5. The "make it yours" studio (key differentiator)

`/create/[game]` is a friendly editor that turns our games into **personal family heirlooms**:
- **Most Likely To / This or That / Trivia:** add your own prompts or questions, e.g. "Who's most likely to... lose Grandpa's glasses?". Mix them with ours.
- **Family names:** enter guest names once; they're used across games (voting lists, cards, certificates).
- **Printable output:** generate a **personalized PDF**, e.g. trivia cards with the family's own questions in our illustrated style. Render it server-side (React-PDF or Playwright on a Netlify function) at US Letter and A4.
- **End-of-party certificates:** "Best Gift Thief 2026", "Bingo Champion" and so on, auto-filled with winners and downloadable as PNG to share. This is organic marketing; put a tiny "made with tiny traditions" mark on them.
- Saving requires a host login (magic link). Everything else works without one.

---

## 6. Landing page (`/`)

- Hero: the night village scene, a title "Party games that host themselves.", the subline "Print it. Scan it. The TV does the rest.", a 15-second looping preview, and buttons for "Try the free demo" and "Get the games on Etsy".
- A game shelf: illustrated cover cards for each game with a "LIVE" badge, "Play demo", and an Etsy link.
- "How it works" in 3 illustrated steps: Print, Scan, Play.
- An FAQ: no app needed, works on any TV with a browser or via phone casting, offline solo mode, privacy.
- Footer with the Etsy shop link: `https://www.etsy.com/shop/TinyTraditionsInc`.

---

## 7. Quality bar and definition of done

- [ ] Looks **hand-crafted**: the scene, grain, characters, springy motion and sound. Nothing looks like a default component library. No emoji in the core UI except the tool icons.
- [ ] Works on: Chrome/Edge/Safari desktop, iOS Safari, Android Chrome, and a TV browser at 1920×1080. Readable from 3 meters.
- [ ] Solo mode works with zero setup. Phones mode: join in under 10 seconds via QR, and handles 2–20 players.
- [ ] Host refresh resumes the room. A player who drops can rejoin with the same name.
- [ ] Unlock codes work; the demo limits work; the Party Box code unlocks everything.
- [ ] Lighthouse: Performance ≥ 90 and Accessibility ≥ 95 on the host page. Keyboard controls (space to roll or draw, arrows to navigate, F for fullscreen, M to mute). `prefers-reduced-motion` respected.
- [ ] Unit tests for every game reducer. A Playwright e2e test for host plus 2 players on Roll & Swap and Bingo.
- [ ] No personal data stored beyond first names in a room (deleted after 12h). Show a privacy note.
- [ ] Deployed on Netlify (`tinytraditions`). Environment variables documented in `README.md`. Supabase migrations committed.

## 8. Build order
1. Brand foundation: tokens, fonts, NightVillage scene, Character, Card, BigButton, sounds.
2. **Roll & Swap LIVE solo**, matching the prototype, plus the unlock flow and demo limits. **Ship this first.**
3. Bingo LIVE solo, then the printable-card JSON endpoint.
4. Rooms and phones (Realtime) for Roll & Swap and Bingo.
5. Trivia, Most Likely To, This or That (the voting games shine with phones).
6. Charades, Three in Five, 60 Second, Left Right, Treasure Hunt.
7. Studio and certificates.
8. Landing page polish, PWA, analytics, e2e tests.

## 9. Don'ts
- Don't add accounts or paywalls in front of play; codes and the demo only.
- Don't use stock clip art or other people's characters. Extend **our** SVG cast in the same style: flat shapes, pip eyes, blush cheeks, no outlines, and only the palette.
- Don't make the UI busy. One big action per screen.
- Don't block on phones; solo must always work.

*Questions about content, the brand or Etsy go to the shop owner. Content in `content/*.json` is final, unless you're adding multiple-choice wrong answers for Trivia.*
