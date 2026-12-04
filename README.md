# tiny traditions LIVE

Party games that host themselves. Each printable from the [Tiny Traditions Etsy shop](https://www.etsy.com/shop/TinyTraditionsInc) has a QR code that opens an animated host on the TV. Phones can join as controllers (no app, no sign-up), and every game also works in solo mode on one screen.

Next.js (App Router, TypeScript) + Supabase (Postgres, Realtime, magic-link auth) + Netlify. The brief is in [`docs/HANDOFF.md`](docs/HANDOFF.md).

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Without Supabase settings everything still works on one machine: unlock codes use the built-in list, rooms live in server memory, and phones talk to the TV through `BroadcastChannel`, so open the phone links as other tabs in the same browser.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests (every game reducer, bingo card generation, the studio) |
| `npm run e2e` | Playwright: TV + 2 phones on Roll & Swap and Bingo, TV + 6 phones on Secret Mission (builds and starts its own server on port 3210) |
| `npm run gen:seed` | Rebuilds `supabase/seed.sql` from `content/*.json` and the unlock codes |
| `npm run gen:svg` | Rebuilds `lib/svg.generated.ts` from `assets/svg/` |
| `python3 scripts/subset-fonts.py` | Rebuilds the WOFF2 fonts in `app/fonts/` (needs `pip install fonttools brotli`) |

To run the e2e suite against a server that is already running, set `E2E_BASE_URL`, e.g. `E2E_BASE_URL=http://localhost:3000 npm run e2e`.

## Environment variables

Copy `.env.example` to `.env.local` for local work, and set the same names in Netlify (Site configuration → Environment variables).

| Name | Where | Required | What it is |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | browser + server | yes in production | Public origin: `https://tinytraditionsinc.fun`. Used for link previews (social cards). Join links and room QR codes use the address the TV is on. |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | for phones across devices | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | for phones across devices | Supabase anon (public) key. Row-level security keeps it safe to ship. |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | no | Optional. The API routes call the `tt_*` database functions, which check their own inputs, so the anon key is enough. If set, it is used instead. Never expose it to the browser. |
| `UNLOCK_SECRET` | server only | yes in production | Long random string that signs the unlock cookie. Changing it logs every device out of its unlocks. |
| `TT_LOCAL_ROOMS` | server only | no | `1` allows in-memory rooms in a production build without Supabase (used by the e2e tests). Never set it on Netlify. |

Without the Supabase variables, solo play, unlock codes, the studio and certificates all work. Phones on other devices need Supabase Realtime, and the studio's "save to an account" option needs Supabase Auth.

## Supabase setup

1. Create a project, then apply the schema (both migrations, in order) and seed:
   ```bash
   supabase db push
   ```
   ```bash
   psql "$DATABASE_URL" -f supabase/seed.sql
   ```
   (or paste `supabase/migrations/20261201000000_init.sql`, `supabase/migrations/20261203000000_rpc_and_secret_mission.sql` and then `supabase/seed.sql` into the SQL editor).
2. **Realtime** is used through broadcast and presence channels only (`room:<CODE>`), so no table replication is needed. If you switch on "private channels only", add policies on `realtime.messages`.
3. **Auth → URL configuration**: set the Site URL to the production origin and add `https://<site>/create/**` (and `http://localhost:3000/create/**` for local work) to the redirect URLs, for the studio's magic-link sign-in.
4. **Auth → Providers → Email**: keep magic links on; passwords are not used.

Tables: `games`, `unlock_codes`, `rooms`, `players` (with `codename` and `score` for Secret Mission), `assignments` (Secret Mission: which mission each agent got and whether it was done, skipped or caught), `events`, `custom_content`, `plays`, all with row-level security and no anon policies. The API routes reach them only through the `tt_*` functions: `tt_create_room`, `tt_get_room`, `tt_get_state` / `tt_put_state` (check `host_secret`), `tt_join_player`, `tt_lookup_code` and `tt_record_play`. Rooms hold first names only and are deleted 12 hours after creation by the hourly Netlify scheduled function in `netlify/functions/cleanup-rooms.mts`. `plays` records which game, how many players, whether it was unlocked and for how long: no names, IPs or identifiers.

## Unlock codes

The QR on each PDF opens `/r/<CODE>`, which stores the unlock in a signed cookie (plus `localStorage` as a backup) and opens the game. A wrong code lands on `/?code=invalid`, where the buyer can type it.

| Code | Unlocks |
|---|---|
| `ROLL-7Q4K` | Roll & Swap |
| `BNGO-3M8T` | Bingo |
| `TRIV-9K2D` | Trivia |
| `CHAR-5W7P` | Charades |
| `MOST-2H6R` | Most Likely To |
| `THAT-8N4C` | This or That |
| `FIVE-4J9X` | Three in Five |
| `MINU-6B3V` | 60 Second Challenges |
| `LEFT-1Z5Q` | Left Right |
| `HUNT-7F2L` | Treasure Hunt |
| `MISS-4R8N` | Secret Mission |
| `NOIR-5X2K` | Murder at the North Pole (sold separately) |
| `PBOX-2026` | Every game except Murder at the North Pole (Christmas Party Box) |

When Supabase is configured the `unlock_codes` table wins, so a code can be added or retired without a deploy. The built-in list in `lib/server/unlock.ts` is the fallback.

## Deploying to Netlify

`netlify.toml` builds with `npm run build` on Node 22, declares the Next.js runtime (`@netlify/plugin-nextjs`, which uploaded and CLI builds don't add on their own), and schedules the room cleanup hourly.

**Live site:** https://tinytraditionsinc.fun (Netlify team "Bro Code"). Every PDF's QR code opens `https://tinytraditionsinc.fun/r/<CODE>`. `NEXT_PUBLIC_SITE_URL`, `UNLOCK_SECRET`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set there.

## How it fits together

- `app/play/[game]` – the TV host for each game. `app/join/[room]` – the phone controller.
- `lib/games/*.ts` – one pure reducer per game (time and random seeds come in through actions, so they are unit-tested without mocks).
- `components/games/*Host.tsx`, `components/phone/*Phone.tsx` – the TV and phone views.
- Rooms are **host-authoritative**: the TV runs the reducer and broadcasts a small view to the phones; phones send intents (roll, vote, buzz, claim). A refreshed TV resumes its room, and a player who drops can rejoin with the same name.
- `app/create` – the "make it yours" studio: family names and custom prompts for Trivia, Most Likely To and This or That (kept in `localStorage`, optionally saved to an account), printable cards, and award certificates.
- PWA: `app/manifest.ts` and `public/sw.js`. After the first visit the service worker fetches every game's host page and its assets in the background, so solo games keep working offline.

### Keyboard (TV)

Space rolls or draws, arrow keys move through rounds and questions, `F` toggles full screen, `M` mutes. `prefers-reduced-motion` turns off the decorative motion.

## Quality checks

Lighthouse on a production build (`next build && next start`), every host page plus `/`, `/create`, `/create/trivia` and `/join`:

- Desktop (the TV): Performance 100, Accessibility 100, Best Practices 100.
- Mobile emulation (slow 4G, 4× CPU): Performance 88–96, Accessibility 100.

## Notes for the shop owner

- **Trivia wrong answers.** `content/trivia.json` came with questions and right answers only. The three wrong answers for each question in `content/trivia-choices.json` were written for this build and are worth a read before Christmas.
- **Bingo words.** The reference printable shows a "Santa Hat" square, which isn't in `content/bingo.json`. The game uses the JSON list, so add it there (and run `npm run gen:seed`) if it should be in.
- **Printable cards** in the studio print through the browser's own print-to-PDF (US Letter or A4), rather than a server-rendered PDF. It needs no server work, works offline and matches the on-screen fonts exactly.
- **QR codes.** Always `https://tinytraditionsinc.fun/r/<CODE>`.
- **Party Box.** `PBOX-2026` unlocks every game except Murder at the North Pole, which is a premium product with its own code (`NOIR-5X2K`). Games marked `premium: true` in `lib/games/registry.ts` are left out of the Party Box (`inBox`). Secret Mission is included.
- **Murder at the North Pole.** The public `games` row holds only the spoiler-free teaser (`content/murder-mystery-demo.json`). The full story (`content/murder-mystery.json`: every secret, clue and the solution) is served by `GET /api/mystery/story` to unlocked browsers only, with `Cache-Control: private, no-store`.
