# Architecture Critique

An honest review, written the way you'd deliver it after three months owning this codebase. Doubles as system-design interview prep — cross-linked from [08/04](../08-interview-prep/04-system-design-from-this-repo.md).

## Strongest design choices (defend these in interviews)

1. **Event log as the progress substrate.** One decision bought: guest mode, offline play, multi-device merge, idempotent sync, audit trail, and rebuildable derived state. Evidence of payoff: the server's `/me` is 8 lines ([progress.ts#L6-L16](../../../apps/api/src/progress.ts#L6-L16)) because it reuses the client's reducer.
2. **Pure, dependency-free core** with `now` injected — 27 fast tests, no mocks ([packages/core](../../../packages/core/src)).
3. **Single write path** for progress (`/sync` only) — one endpoint to secure and reason about (API-01 held; verified: no other progress mutations exist in [apps/api/src/routes](../../../apps/api/src/routes)).
4. **Content as compiled immutable artifacts** — human-editable source, machine-checked output, cache-forever delivery ([compile.ts](../../../packages/content/src/compile.ts), [content routes headers](../../../apps/api/src/routes/content.ts#L33)).
5. **Right-sized security controls for the stage:** hashed refresh tokens, rotation, argon2, and startup failure when production uses the default secret ([env.ts#L18-L20](../../../apps/api/src/env.ts#L18-L20)). These address realistic failure modes alongside product behavior.

## Risks and tradeoffs (confirmed vs hypothesis)

| # | Issue | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Zero automated tests outside core (API, web, mobile untested) | **Confirmed** | only `packages/core/src/*.test.ts` exist |
| 2 | Gamification values are client-asserted | **Partly fixed since authoring**: xp is now clamped to the authored per-lesson value ([sync.ts#L90-L97](../../../apps/api/src/routes/sync.ts#L90-L97)), but unknown lesson ids get the catalog max (risk-register R3) | [sync.ts#L18-L33](../../../apps/api/src/routes/sync.ts#L18-L33) |
| 3 | Backdated `occurredAt` accepted (only future is clamped) → streak forgery | **Confirmed** | [sync.ts#L113-L114](../../../apps/api/src/routes/sync.ts#L113-L114) |
| 4 | Tokens in localStorage (web) — XSS-readable | Confirmed by design | [progress.tsx#L21](../../../apps/web/src/lib/progress.tsx#L21) |
| 5 | No rate limiting anywhere | **Fixed since authoring**: global 300/min plus 10/min on auth routes | [app.ts#L22-L25](../../../apps/api/src/app.ts#L22-L25), [routes/auth.ts#L14-L15](../../../apps/api/src/routes/auth.ts#L14-L15) |
| 6 | Duplicated store policy web/mobile will drift | Hypothesis (structural) | parallel files compared in [boundaries](01-boundaries-and-layers.md) |
| 7 | Event zod schema duplicated from core types | Confirmed | [sync.ts#L35-L64](../../../apps/api/src/routes/sync.ts#L35-L64) |
| 8 | Per-request full-history reduce | Confirmed, currently cheap | [progress.ts#L6-L16](../../../apps/api/src/progress.ts#L6-L16) |
| 9 | Unchunked client push vs 500-event server cap | **Fixed since authoring**: both clients now send `slice(0, 500)` | [sync.ts#L66](../../../apps/api/src/routes/sync.ts#L66) vs [mobile progress.tsx#L63-L64](../../../apps/mobile/src/lib/progress.tsx#L63-L64), [web progress.tsx#L94-L96](../../../apps/web/src/lib/progress.tsx#L94-L96) |
| 10 | Register race returns 500 not 409 under concurrent duplicate emails | Hypothesis (code-read) | [routes/auth.ts#L23-L26](../../../apps/api/src/routes/auth.ts#L23-L26) |

## Prioritized improvements — "owning it for 3 months"

Each with migration path + test strategy, because recommendations without those are opinions.

1. **API integration test suite** (week 1). This reduces the risk of every later change. Use Vitest and `buildApp()` against a containerized or embedded Postgres (Testcontainers or a transaction-rollback harness); add regression tests for register, login, refresh, and sync idempotency (`accepted` counts and replay invariance). No product-code change is required because `buildApp({databaseUrl})` already provides the needed injection point ([app.ts#L18-L26](../../../apps/api/src/app.ts#L18-L26)).
2. **Single-source event schemas** (week 1–2). Move zod schemas into `packages/core`, `z.infer` the types, API imports the schemas. Migration: additive, zero behavior change; tests: typecheck + existing manual smoke → then covered by (1).
3. **Server-side XP derivation** (week 2–3, before any social feature). `/sync` looks up `lessonId` in the bundle (API already has it on disk), computes xp server-side, ignores client value (keep field for compat, log divergence first — *measure before enforcing*). Test: sync a forged 100xp event, expect derived value.
4. **Sync status surfacing + backoff** (week 3). Expose outbox length + last-sync time in `/me`-adjacent UI; add exponential backoff with jitter. Test: reducer-level unit tests + a fake-timer store test.
5. **Snapshot table when p95 `/me` > ~50ms** (someday). `user_state(user_id, last_event_id, progress jsonb)`; rebuild on mismatch. Deliberately last: it re-introduces cache-drift risk, which the current design elegantly lacks. Migration: additive table, dual-read with comparison logging first.

Not recommended despite temptation: rewriting clients' stores into one shared abstraction *before* tests exist (change risk exceeds drift risk today), and switching to httpOnly cookies *while* the only client is same-team (do it when third-party embedding or real traffic appears).

## Drill

Pick improvement #3 and write its one-page design note: goal, non-goals, invariant ("displayed XP must equal server-derived XP after sync"), rollout (log-only → enforce), rollback (flag), test list. 30 minutes, timed.

Self-grade — Strong: your note includes the offline wrinkle (client must predict xp locally → shared function in core keeps prediction and enforcement identical — the repo's own philosophy, applied).
