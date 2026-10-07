# Fast Track — one weekend

Goal: by Sunday night you can run the stack, trace two end-to-end flows, make one safe change, and explain the architecture aloud for 90 seconds.

## 1. Install and run (Saturday morning)

All commands from repo root. *Verified* = executed successfully during curriculum authoring (2026-07-09); *inferred* = read from scripts but not run here.

```bash
pnpm install                 # verified
pnpm content:build           # verified — compiles YAML course → packages/content/dist
docker compose up -d         # verified — Postgres on localhost:5433 (5432 avoided deliberately)
pnpm db:migrate              # verified — drizzle-kit applies packages/db/migrations
pnpm api:dev                 # verified — Fastify on :3001
pnpm web:dev                 # verified — Next.js on :3000
pnpm mobile:start            # inferred — Expo dev server; needs a device/emulator
pnpm test                    # verified then — 27 vitest tests in packages/core (2026-07-09); core now has 15 *.test.ts files
```

> **Baseline note (re-checked 2026-10-07).** The "verified" marks above are from the 2026-07-09 run of a 5-unit / 17-lesson course. The course has since grown to 5,344 unit YAMLs under `packages/content/course/en-tl/units/`, and `CLAUDE.md` puts the compile at ~10 minutes. Several API and client weaknesses this curriculum teaches have been fixed in code: rate limiting, `/ready`, per-event `/sync` rejection, XP clamping, client batch chunking, and CI. [09-reference/risk-register.md](09-reference/risk-register.md) marks each one **Fixed / Partly fixed / Open** with current anchors. Anchors into `apps/api` were re-mapped to the current code. Many anchors into `apps/web`, `apps/mobile` and the content compiler still describe the July layout, so when one misses, search for the named symbol.

Order matters: `content:build` must run before the web build and before the API can serve content (`packages/content/dist` is gitignored). The web app no longer imports the bundle. Its `predev`/`prebuild` script copies the compiler's chunk tree (`dist/web/`) to `public/content`, and [web/src/lib/content.ts](../../apps/web/src/lib/content.ts#L15-L32) fetches only the chunks a screen needs (PERF-01). Mobile fetches the same tree from the API's `/content/web/*` route ([routes/content.ts#L37-L66](../../apps/api/src/routes/content.ts#L37-L66)).

## 2. First 10 files, in this order

| # | File | Why |
| --- | --- | --- |
| 1 | [README.md](../../README.md) | Architecture summary + deliberate simplifications |
| 2 | [package.json](../../package.json) | Workspace scripts — the verbs of this repo |
| 3 | [packages/core/src/types.ts](../../packages/core/src/types.ts#L8-L115) | The whole domain model in one file |
| 4 | [packages/core/src/events.ts](../../packages/core/src/events.ts#L13-L149) | The event log — the repo's central idea |
| 5 | [packages/core/src/session.ts](../../packages/core/src/session.ts#L25-L84) | Lesson state machine (pure, no React) |
| 6 | [packages/db/src/schema.ts](../../packages/db/src/schema.ts#L14-L59) | Three tables; notice what's *not* stored |
| 7 | [apps/api/src/routes/sync.ts](../../apps/api/src/routes/sync.ts#L79-L123) | The only write path for progress |
| 8 | [apps/web/src/lib/progress.tsx](../../apps/web/src/lib/progress.tsx#L21-L124) | Client store: outbox + baseline overlay |
| 9 | [apps/web/src/components/LessonPlayer.tsx](../../apps/web/src/components/LessonPlayer.tsx#L33-L120) | Where UI meets the core engine |
| 10 | [packages/content/src/compile.ts](../../packages/content/src/compile.ts#L108-L166) | Authoring format → runtime format |

## 3. Trace two flows

Do these with the code open, filling a scrap trace table (step → file → data shape). Full versions in [key flows](01-codebase-cartography/05-key-flows.md).

1. **Answer an exercise (web):** click a word chip in `TapsView` → `LessonPlayer.check()` → `submitAnswer()` in core → wrong answers append a `hearts_lost` event. Start at [LessonPlayer.tsx#L93](../../apps/web/src/components/LessonPlayer.tsx#L93-L101).
2. **Sync progress:** `addEvents` writes localStorage outbox → debounced effect → `POST /sync` → server inserts with `onConflictDoNothing` → response becomes the new client baseline. Start at [progress.tsx#L80](../../apps/web/src/lib/progress.tsx#L80-L124), then [sync.ts#L41](../../apps/api/src/routes/sync.ts#L79-L123).

## 4. One small safe change

Add a new accepted alternate answer to one exercise: in [001-greetings.yaml](../../packages/content/course/en-tl/units/001-greetings.yaml), find the `Mabuti ako.` translate exercise and add an entry to `accept:`. Then `pnpm content:build` and replay the lesson at `http://localhost:3000/lesson/greetings-4`. Zero product-code changes, full pipeline exercised.

## 5. One test to run and one to read

```bash
pnpm --filter @aral/core test          # verified: 27 pass
```

Read [events.test.ts](../../packages/core/src/events.test.ts#L23-L29) ("is order-independent") and answer: *why must event reduction be order-independent in this system?* (Answer: offline batches from multiple devices arrive late and interleaved; state must converge regardless — this is the consistency story of the whole app.)

## 6. Teach-back (the interview rep)

Say aloud, 90 seconds, no notes: *"Aral stores user progress as an append-only event log. Clients derive all state locally from events, so guest mode and offline play are free. Sync is one idempotent batch endpoint; the server folds the same events with the same shared function. The tradeoff is that derived state must be recomputable and event schemas become a public contract."* Then answer your own follow-up: what breaks if a client clock is wrong? (See [reduceEvents clamp](../../packages/core/src/events.ts#L61-L63).)

## What the fast track skips

Mobile (SQLite outbox, bundle hot-swap), auth token rotation, the content compiler internals, testing strategy, and everything about *why alternatives were rejected*. That's the rest of the curriculum.
