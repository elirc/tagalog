# Verification Log

Running record of what was inspected and executed while writing this curriculum. Maintained during authoring, not reconstructed.

This is a dated baseline, not the current project status. See the root README
and rerun the commands before relying on counts or build results.

## Environment

- Date: 2026-07-09 (afternoon/evening, local)
- Machine: Windows 11, Node v22.16.0, pnpm 9.12.3, Docker 29.2.1
- Repo state: single commit `bffcb13` ("Initial build: Aral Tagalog learning app monorepo"), clean tree before docs were added.

## Commands executed and results

| Command | Result |
| --- | --- |
| `pnpm install` | ✅ completes (run multiple times during build-out) |
| `pnpm --filter @aral/core test` | ✅ 27 tests pass (5 files) — re-run 2026-07-09 19:34 |
| `pnpm content:build` | ✅ "compiled en-tl v1: 5 units, 17 lessons, 136 exercises, 83 audio refs"; warns all 83 audio refs unrecorded |
| `docker compose up -d` | ✅ Postgres 16 on host port 5433 (5432 occupied on this machine) |
| `pnpm --filter @aral/db generate` / `migrate` | ✅ migration `0000_mixed_toad.sql` generated and applied |
| `pnpm --filter @aral/api start` + curl smoke | ✅ `/health` ok; register → sync (2 events) → replay same batch → `/me`; replay did **not** double-count (accepted=1, xpTotal unchanged) |
| `pnpm --filter @aral/web build` | ✅ Next 15 build, type-checked, 6 routes |
| `pnpm -r typecheck` | ✅ all packages clean (after pinning `@types/react` via root pnpm override) |
| `curl http://localhost:3000/{,lesson/greetings-1,login}` (dev server) | ✅ all 200 |
| `pnpm mobile:start` / device run | ❌ **not executed** — no emulator/device in this environment |

## Anchor verification

All file/line anchors in these docs were harvested with `grep -n` against the working tree on 2026-07-09 immediately before writing (core exports, API routes, web store/player, mobile libs, db schema, compiler). Anchors are start-of-symbol accurate; ranges extend to the end of the cited block as read in the same session.

## Known uncertainties / not covered

- **Mobile runtime behavior is unverified.** `apps/mobile` typechecks but was never executed on a device. Claims about it are code-reading claims, labeled accordingly.
- **No API integration test suite exists** — API behavior claims rest on the manual curl smoke test above plus code reading. (This is itself a curriculum ticket: see [good-first-tickets](../06-contribution-practice/01-good-first-tickets.md).)
- Audio playback paths return 404 for all refs (no clips recorded); players are designed to fail silently — verified by reading [web audio.ts](../../../apps/web/src/lib/audio.ts) / [mobile audio.ts](../../../apps/mobile/src/lib/audio.ts), not by listening.
- `expo-av` deprecation status relative to current Expo SDK not re-verified against upstream docs.
- Argon2 parameter defaults (`@node-rs/argon2`) not benchmarked; assumed library defaults.

## Additions during doc authoring

- 2026-07-09: created `docs/upskill/**` (docs only; no product code touched). Verified `git status` shows only additions under `docs/`.

## Re-check on 2026-10-07 (static; nothing installed or run)

Checked against the `elirc/tagalog` snapshot `0cf9605`. That clone has a single squashed commit, so the July file versions could not be diffed; old anchors were re-mapped by reading each citing sentence against the current code.

**What changed in the code since authoring (read, not run):**
- `apps/api/src/app.ts` was rewritten. It has env-driven CORS (L20-L21) and global `@fastify/rate-limit` (L22-L25), `/health` (L28) plus a DB-touching `/ready` (L29-L37), and routes registered in a child context so per-route limits attach (L38-L46).
- `apps/api/src/routes/sync.ts` was rewritten. It loads an XP catalog from `lesson_xp.json` (L18-L33), the event schema moved to L35-L64 and the 500 cap to L66, events are validated one by one with a `rejected` list (L68-L103), XP is clamped to the authored value (L90-L97), and the future-timestamp clamp moved to L113-L114.
- `apps/api/src/routes/auth.ts` gained three lines at L14-L15 (a 10/min per-route limit), which shifts every later line by +3. That mapping was checked at register (L18), login (L38), refresh (L48) and `issueTokens` (L65).
- `apps/api/src/auth.ts` is 47 lines, so `requireAuth` ends at L46.
- `apps/api/src/routes/content.ts` adds the chunk route `/content/web/*` (L46-L66) with a path-pattern check plus a resolved-path containment check.
- `apps/web/src/lib/progress.tsx` chunks pushes at 500 (L94-L96), removes only sent ids (L101-L108) and raises `needsRelogin` on a dead refresh token (L119-L123). `apps/web/src/lib/content.ts` fetches a chunk tree instead of importing the bundle (L15-L32). Course-position logic moved to `packages/core/src/course.ts`.
- `.github/workflows/ci.yml` exists: install → cached content build → core + content tests → typecheck → web build. There are still no tests under `apps/`.
- Content: 5,344 unit YAMLs in `packages/content/course/en-tl/units/`. The sample unit is `001-greetings.yaml`, not `01-greetings.yaml`. `packages/core` has 15 `*.test.ts` files.

**What this pass did to the docs:**
- Re-mapped 129 anchors into `app.ts`, `routes/sync.ts`, `routes/auth.ts`, `routes/content.ts` and `progress.ts`.
- Fixed the `auth.ts#L36-L50` / `#L9-L50` / `#L40-L48` ranges, which ran past EOF.
- Renamed the `01-greetings.yaml` links.
- Rewrote the risk register with a status column. R1, R2, R6, R7 and R11 are Fixed; R3 and R10 are Partly fixed; R16 (no API tests) and R17 (concurrent refresh of one token can fork the session, `routes/auth.ts` L52-L61) are new.
- Marked the CI, `/health`, per-event sync, rate-limit and chunking tickets as shipped, each with a **Check** that turns it into a read-the-fix exercise.
- Corrected the security-checklist rows for CORS and rate limiting and the observability claims. Per-request logs are off by default in production because `logLevel` defaults to `"warn"`, `env.ts` L29-L30.

**Not re-mapped (known stale):** many anchors into `apps/web/src/**`, `apps/mobile/src/**`, `packages/content/src/compile.ts` and `packages/core/src/**` still describe the July layout. They resolve to real lines, but not always to the named symbol. When one misses, search for the symbol. The counts in the "Commands executed" table above (27 tests; 5 units / 17 lessons / 136 exercises) are July figures.
