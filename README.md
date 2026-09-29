# Aral — Learn Tagalog

A free Duolingo-style app teaching **Tagalog to English speakers**. Web (Next.js) +
mobile (Expo) clients share all game logic through a pnpm/Turborepo monorepo;
the backend is Fastify + PostgreSQL. Built to the spec in `SPEC.md` with a few
documented simplifications (see below).

## Layout

```
apps/
  api/       Fastify REST API — auth, /sync, content serving
  web/       Next.js app — course map, lesson player, guest mode + accounts
  mobile/    Expo app — same features, offline-first with SQLite outbox
packages/
  core/      Pure-TS game engine: exercise types, grading, session state
             machine, hearts/streak/XP, progress-event reducer (unit tested)
  content/   YAML course sources + Zod-validated compiler → versioned JSON bundle
  db/        Drizzle schema + migrations (users, refresh_tokens, progress_events)
  ui/        Shared design tokens (colors/spacing/radii)
  config/    Shared tsconfig
```

## Quickstart

```sh
pnpm install
pnpm content:build            # compile YAML → packages/content/dist (required once)

# backend (needs Docker, or point DATABASE_URL at any Postgres)
docker compose up -d          # Postgres on localhost:5433
pnpm db:migrate
pnpm api:dev                  # http://localhost:3001

# web
pnpm web:dev                  # http://localhost:3000

# mobile (Expo Go or dev build)
pnpm mobile:start
```

The web and mobile apps are fully playable **without an account or backend**
(guest mode, progress on device). Register/login to sync progress via the API.

```sh
pnpm test        # core engine tests (vitest)
pnpm typecheck   # all packages
pnpm build       # turbo: content bundle + web build
```

## How the pieces fit

- **Content pipeline:** author YAML in `packages/content/course/en-tl/`, run
  `pnpm content:build`. Zod validates, the compiler emits an immutable
  versioned bundle + audio manifest, plus the split chunks the web app
  fetches (see below). Mobile ships the bundle in the binary and hot-swaps
  newer versions downloaded from the API. See `packages/content/README.md`.
- **Progress = events:** every lesson completion / heart change is an
  append-only `ProgressEvent` with a client-generated UUID. Clients reduce
  events locally (`reduceEvents` in core); `/sync` inserts them idempotently
  and returns server-derived progress as the new client baseline. This is what
  makes offline sync conflict-free (OFF-03): replays are no-ops, streaks use
  device timestamps, hearts replay with regeneration.
- **Hearts:** 5 max, −1 per mistake, +1 per 4h (computed from timestamps, works
  offline), refill by practicing a completed lesson (practice runs are
  heart-free). Ads hooks exist behind `AdsProvider` in core; v1 ships a no-op.
- **Streaks:** local-midnight rollover using the device IANA timezone.

## Deliberate simplifications vs. the spec

- **No content tables in Postgres.** Bundles are immutable versioned files;
  the API serves them straight from `packages/content/dist`. The DB only holds
  users + progress events. Content tables can be added later without touching
  clients (they only see bundles).
- **Single `progress_events` table** instead of `xp_events` +
  `lesson_completions` + `user_state` — same event-sourced idea (DAT-02), less
  schema. Derived state is computed by the shared reducer; a cache table can
  be added if `/me` ever gets slow.
- **Web fetches content in chunks, not one bundle.** The compiled course is
  ~75 MB (5,830 units, mostly generated spaced-review passes), so importing it
  put every exercise in the JS bundle of every route — 6.2 MB of shared JS.
  The compiler now also emits `dist/web/`: a ~2 KB index of sections, one
  ~110 KB chunk per section, one ~14 KB chunk per unit, and a lessonmap
  sharded by lesson-id prefix for deep links. `apps/web/scripts/sync-content.mjs`
  copies that tree into `public/content` on `predev`/`prebuild`, and
  `apps/web/src/lib/content.ts` fetches a screen's chunks on demand. Content
  updates still ride deploys. Mobile fetches the same tree from the API
  (`GET /content/web/*`), caches every chunk it has seen on device, and
  prefetches the learner's current section and next few units — so a normal
  session plays offline, but the whole course is no longer downloaded up front
  (OFF-01 as originally written is retired; a cold first launch needs network).
- **Audio files aren't recorded yet.** Many exercises and vocabulary entries
  have an `audio` reference; players use target-language TTS when a recording
  is missing. Record clips into
  `packages/content/audio/en-tl/<ref>.mp3`, or generate with Piper via
  `packages/content/scripts/generate-audio.mjs` (AUD-02).
- **Ads are a no-op provider** (GAM-04 seam is in place; AdMob lands in M5).

## Course content status

583 authored units across eight sections contain 3,544 lessons and 28,388
exercises. Nine generated retrieval passes per unit bring the compiled course
to 5,830 units, 35,440 lessons, and 283,880 exercises. All five exercise
types are represented, including `ng`/`nang` and hyphen-tolerance grading
(CNT-04). Fluent-speaker review is still recommended before treating the
course as authoritative. `pnpm --filter @aral/content qa` checks authored
units in seconds; see `docs/AUTHORING.md`.

## Deploying (near-zero cost)

- **API:** Fly.io/Railway/Render from `apps/api/Dockerfile` (build context =
  repo root). Set `DATABASE_URL` (Neon/Supabase free Postgres), a long random
  `JWT_SECRET`, `CORS_ORIGIN=https://<your web host>`, and `TRUST_PROXY=1`.
  Run migrations as a release step:
  `pnpm --filter @aral/db migrate`. Health: `/health` (liveness),
  `/ready` (DB reachable).
- **Web:** Vercel — `apps/web/vercel.json` already installs and builds from
  the repo root. Set `NEXT_PUBLIC_API_URL` to the API's public URL.
- **Mobile:** EAS builds; set `extra.apiUrl` in `app.json` to the deployed API.

### Production checklist

1. `pnpm test && pnpm typecheck && pnpm --filter @aral/web build` are green
   (CI runs the same on every push).
2. `JWT_SECRET` is set and is not the dev placeholder — the API refuses to
   boot otherwise.
3. `CORS_ORIGIN` lists exactly the web origin(s); unset means *no* browser
   origin is allowed outside development.
4. `pnpm --filter @aral/db migrate` has run against the production database.
5. `NEXT_PUBLIC_API_URL` on the web deploy points at the API over HTTPS
   (a plain-http API from an https page is blocked as mixed content).
6. Bump `version` in `packages/content/course/en-tl/course.yaml` whenever
   published content changes — chunk URLs are cached for a year keyed on it.
7. Smoke it: `BASE=https://<web host> pnpm --filter @aral/web e2e` plays a
   lesson end to end against the live site (needs local Chrome).
