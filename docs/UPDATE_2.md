# Tiny Traditions LIVE — Update 2 (Dec 3, 2026)

Hand this file and the `content/` folder to the Claude that builds the LIVE site
(Next.js + Supabase + Netlify, live at **https://tinytraditionsinc.fun**).
Everything in the original HANDOFF.md still applies. This update adds one new game
and replaces the content of two existing games.

## 1. Domain (already live, keep it)
- All new PDFs print QR codes to `https://tinytraditionsinc.fun/r/<CODE>`.
- `tinytraditions.netlify.app` belongs to someone else. Never use it anywhere.

## 2. NEW GAME: Secret Mission LIVE  — must ship before the Etsy listing goes live
| Slug | Code | Etsy product |
|---|---|---|
| `secret-mission` | `MISS-4R8N` | Christmas Secret Mission Game (60 missions) |

- Seed the product code `MISS-4R8N` → game `secret-mission`, exactly like the other codes.
  `https://tinytraditionsinc.fun/r/MISS-4R8N` must unlock and open the game.
- Content: `content/secret-mission.json` (60 missions, types `Say it` / `Do it` / `Sneaky`).
- **How it plays**
  1. Host opens the game on the TV and creates a room. The TV shows a big join QR + 4-letter room code.
  2. Each guest joins on their own phone, types a name, and gets an **agent codename** (e.g. "Agent Gingersnap").
  3. Each phone privately shows **one random mission** (never shown on the TV). Host can pick which types are in play (kids mode = Say it + Do it only).
  4. Phone buttons: **Done (+2)** → confirms and deals a new mission; **Skip** (max 2 per player); **Catch an agent** → pick a player and type a guess of their mission; the accused confirms right/wrong on their phone (right = catcher +1 and the accused gets a new mission; wrong = catcher −1).
  5. TV shows a **live leaderboard** (codename, points), a "mission completed!" toast with a stamp animation, and a "BUSTED!" toast when someone is caught. No mission text on the TV until the end.
  6. **Debrief screen** at the end: every completed mission revealed one by one ("Agent Tinsel got Grandma to say *jingle*!"), then awards: Top Agent, Master of Disguise (most missions, never caught), Eagle Eye (most catches), Busted! (caught most).
- **Look:** "Top Secret Elf Agency" — evergreen `#0F3B2E`, candy red `#D62828`, paper `#F6F3EA`, gold stamp `#E9C46A`, ink `#1C1A17`. Mission cards look like paper dossiers with a red TOP SECRET / CLASSIFIED stamp. Thick ink outlines, no blur, no dark vignettes.
- Supabase: `rooms`, `players` (room_id, name, codename, score), `assignments` (player_id, mission_n, status: active/done/skipped/caught). Use Realtime for the leaderboard.

## 3. UPDATED CONTENT (replace the old JSON)
- `content/treasure-hunt.json` — now **two levels**: `kids` (10 rhyming clues) and `teens` (10 riddles). Card N is hidden at the answer of card N−1; the last card's location is chosen by the parent.
  TV/phone flow: pick level → show clue 1 → **Found it!** → next clue; **Hint** button (shows the first letter of the answer, then the full answer after 2 taps); timer; confetti finale "You found the treasure!".
- `content/minute-challenges.json` — now **20 games** (title, need, how). Keep the giant 60s timer, the last-10-seconds tension sound, team scoreboard (up to 4 teams), and add a **Random game** spinner.

## 4. Theme notes for these screens
- Treasure Hunt: "North Pole Map" — forest `#1E4D3A`, berry `#C8102E`, parchment `#FBF2DF`, gold `#D9A441`, dotted map trails.
- Minute to Win It: "Candy Cane Arcade" — peppermint `#E63946`, mint `#2A9D8F`, night `#1D3557`, gold `#FFC21A`, candy-stripe borders, giant round stopwatch.

## 5. Done means
- `/r/MISS-4R8N`, `/r/HUNT-7F2L`, `/r/MINU-6B3V` all open the right game on a phone and a TV.
- 6 phones can play Secret Mission at once with the leaderboard updating within 1 second.
- Tell the shop owner when Secret Mission is live so its Etsy listing can be published.
