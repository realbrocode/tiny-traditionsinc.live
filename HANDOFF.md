# Handoff: tiny traditions LIVE

Context for the next Claude session on this repo. Written 2026-12-04.

## What this is
Christmas party games that run on a TV, with every guest playing on their own phone. Sold on Etsy as printable kits with unlock codes.
- Live site: https://tinytraditionsinc.fun. In anything user-facing, use this domain only and never the netlify.app host.
- Repo: `realbrocode/tiny-traditionsinc.live`. `main` deploys to production on Netlify (project `tinytraditions-7ytw`).
- Data: Supabase project `fkvyosmynbyjszqzprgv`, through `tt_*` SECURITY DEFINER RPCs and Realtime broadcast on `room:CODE`.

## State right now
- `main` = `e4903ab` ("Murder at the North Pole", PR #4). It is deployed and verified live.
- No PR is open. The working branch `claude/charming-mendel-tuhj3k` matches what was merged.
- Twelve games: 11 in the Party Box, plus 1 premium game, Murder at the North Pole.

## Stack and layout
- Next.js 16.5 (Turbopack), React 19, TypeScript, vitest, Playwright.
- `lib/games/*.ts`: each game is a pure, host-authoritative reducer. Tests sit next to the code.
- `lib/games/registry.ts`: game metadata (`GAMES`, `premium`, `inBox()`).
- `components/games/*Host.tsx`: TV screens. `components/phone/*Phone.tsx`: phone screens. `components/phone/PlayerApp.tsx`: the phone shell.
- `components/room/HostRoom.tsx`: room lifecycle. `useHostRoom({game, view, privateView, onPlayers, onAction})`.
- `lib/room/seal.ts`: private per-phone views are sealed with ECDH P-256 + AES-GCM.
  - The host pins each phone's key on its first hello.
  - A listener on the room channel sees only ciphertext.
- Unlock: `lib/server/unlock.ts` and `lib/useUnlock.ts`.
  - `isUnlocked(set, slug) = set.has(slug) || (set.has('*') && inBox(slug))`.
  - The Party Box code (`*`) does NOT unlock premium games.
- Murder mystery story:
  - The full story is in `content/murder-mystery.json`. It is served only by `GET /api/mystery/story` (403 without an unlock).
  - The public demo and the games row hold only the teaser (`content/murder-mystery-demo.json`).
  - Never put story secrets in client code.
- Printable kit: `npm run kit` writes `kit/out/murder-mystery-{letter,a4}.pdf`. The folder is git-ignored. The script refuses to build if private strings would end up in the kit.
- Seed: `npm run gen:seed` regenerates `supabase/seed.sql`. Migrations are in `supabase/migrations/`.
- Design and plan for the murder mystery: `docs/superpowers/specs/2026-12-04-murder-mystery-design.md`, `docs/superpowers/plans/2026-12-04-murder-mystery.md`.

## Codes
- `PBOX-2026`: Party Box (all box games).
- `MISS-4R8N`: Secret Mission.
- `NOIR-5X2K`: Murder at the North Pole.
- Test codes are listed in `README.md`. Do not print or repeat the UNLOCK_SECRET value, and never ask the user to paste secrets.

## Run and test
```bash
npm test             # vitest: 116 tests, all passing
npm run typecheck
npm run e2e          # builds and serves on :3210 with TT_LOCAL_ROOMS=1 (BroadcastChannel rooms, no Supabase)
E2E_BASE_URL=https://tinytraditionsinc.fun npx playwright test e2e/murder-mystery.spec.ts --trace off
```
- In the cloud container, set `NODE_USE_ENV_PROXY=1` for Node to reach the internet.
- From the cloud container, `*.netlify.app` is blocked and `tinytraditionsinc.fun` is reachable.
- The PBOX e2e test can flake once on the live site: "Start the party" gets clicked before the page hydrates. On a re-run it passed 2/2.

## Working rules the user set
- Reply in Roman Urdu / English, short and clear.
- Develop on `claude/charming-mendel-tuhj3k` and open draft PRs.
- Ask before any merge to `main`, because a merge deploys to production.
- No force pushes. No model IDs in commits or PRs.
- Keep the user's email and any keys private.

## Open items
1. **Waiting on the user:** OK the wording of Ginger's new public costume in `content/murder-mystery.json`: "Round spectacles, a neat bun and a sensible cardigan. Carry a little notebook and pencil."
   - The old "green velvet coat" matched Exhibit C and gave the killer away.
   - Sugarplum Sally now wears a dress in Christmas green.
2. **Deferred minor:** if an award ends in a tie, the confetti sticker on the final screen shows only the first winner. The award cards show all of them.
3. **Deferred minor:** the reducer lets a departed player be an award target. The phone UI never offers them.
4. **Accepted risk:** the TV keeps the full story in localStorage while hosting. Someone who inspects the host laptop can read the solution.
5. **Marketing:** the Etsy listing copy and Instagram posts were made in earlier sessions and are not in the repo. The user has the files, including a murder mystery IG post (1080×1350) and the kit PDFs.
