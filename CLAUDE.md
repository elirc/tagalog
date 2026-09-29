# Aral monorepo notes

- pnpm workspaces + Turborepo. Node ≥20. `pnpm install` at root.
- Build order matters once: `pnpm content:build` must run before the web
  build and before the API can serve content (`packages/content/dist` is
  gitignored). Turbo handles this for `pnpm build`. The compile takes ~10 min
  (longer when RAM is short) — 5,830 unit YAMLs. Mobile no longer bundles
  content: it fetches the same `dist/web` chunk tree from the API
  (`GET /content/web/*`) and caches them on device.
- All game logic lives in `packages/core` (pure TS, no platform deps) — add
  features there first, with vitest tests (`pnpm test`), then wire UI per app.
- Progress is event-sourced: clients append `ProgressEvent`s (UUID ids),
  `/sync` is the only write path, `reduceEvents` derives state on both sides.
  Don't add direct state-mutation endpoints.
- Content: YAML in `packages/content/course/en-tl/`, schema in
  `src/schema.ts`. Bump `version` in `course.yaml` when editing published
  content. Most units are generated review passes
  (`scripts/generate-spaced-reviews.mjs`) — edit the base unit, regenerate.
  While authoring, `pnpm --filter @aral/content qa [prefix…]` checks units
  and vocab in seconds (see `docs/AUTHORING.md`); the full compile is the
  final gate, not the iteration loop.
- The compiled course is ~60 MB, so **nothing may load it whole**. The
  compiler emits a tier of chunks in `dist/web/` (index -> section -> unit,
  plus a sharded lessonmap); the web app copies them to `public/content` via
  `scripts/sync-content.mjs` (`predev`/`prebuild`) and fetches them at
  runtime through `src/lib/content.ts`. Never `import` `@aral/content/bundle`
  into web code — that is what put a 6 MB chunk on every route.
  `pnpm --filter @aral/content test` checks the emitted tree is consistent.
- Course-position logic (is a unit started/finished, where am I) lives in
  `packages/core/src/course.ts` and works on stubs, resting on the fact that
  completed lessons are a *prefix* of course order.
- The API validates claimed XP from `dist/lesson_xp.json`, not the bundle.
- Local Postgres: `docker compose up -d` → localhost:5433 (5432 is taken on
  this machine). Migrations: `pnpm db:migrate` (drizzle-kit).
- Web dev expects the API on localhost:3001 (`NEXT_PUBLIC_API_URL` to change).
- `@types/react` is pinned via root pnpm override to keep web and Expo on the
  same version — don't add per-app versions.
