# Handoff — Aral (Tagalog course) expansion, 2026-09-22

Start here. This folder is for a fresh model picking up a multi-round
content + app expansion that was interrupted by an API session limit.
Read this file, then `STATE.md`, then `NEXT-STEPS.md`. Everything else is
reference.

## The task the user gave

> "improve app and add more content — use Opus to build, Fable to review and
> delegate" — then "finish, 7 Opus subagents to build" — then "finish, more
> of same using mostly Opus but some Fable, adding more content".

Interpretation that was followed: the coordinator (this role) plans, spawns
Opus subagents to author six-unit batches of course content (and a few app
features), reviews every unit line-by-line itself, sends fix lists back to
the same agent, and at the end runs the content pipeline once.

## What "done" looks like

1. Every round-3 content task finished and reviewed (see `STATE.md` for the
   exact gaps: 4 grammar units, 4 mastery units + 2 broken ones, the
   expansion of units 005–012, two id collisions to resolve).
2. `pnpm --filter @aral/content qa` prints "no problems".
3. Review passes regenerated, course compiled (`course.yaml` is already at
   `version: 6`), `validate:web` and `reviews:validate` green.
4. `packages/core` tests green; `tsc --noEmit` clean in core, web, mobile,
   api, content.
5. `pnpm --filter @aral/web build` succeeds.
6. README "Course content status" numbers and CHANGELOG updated to final
   counts.
7. Work committed in logical commits (see `COMMIT-PLAN.md`). Nothing has
   been committed yet — the whole expansion, plus the pre-existing 1.0.0
   release work, is in the working tree (2,100+ files).

## Two things that will bite you

- **Memory.** This 16 GB machine runs at ~0.3–1.3 GB free (VS Code ~4 GB,
  Chrome ~3 GB, ChatGPT, ~35 Codex node servers). The harness kills
  background commands when memory is critically low — it killed the content
  compile and the review generator mid-run twice. Run the heavy steps
  (generate ≈16 min, compile ≈27 min under pressure, `next build`) one at a
  time, with no agents verifying concurrently, and ask the user to close
  apps first. `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1` in the Claude
  Code environment disables the reaping (must be set before launch).
- **Rate limit.** Eight concurrent agents hit "You've hit your session
  limit" (resets 11:10am America/Los_Angeles). Spawn fewer agents at a time
  (3–4) and prefer resuming work over re-authoring.

## Repo orientation (beyond CLAUDE.md)

- Course YAML: `packages/content/course/en-tl/units/NNN-slug.yaml`
  (hand-authored, prefix decides order; each section owns a 100-block, see
  `docs/AUTHORING.md`), `review-NN-*.yaml` (generated — never hand-edit),
  `vocab.yaml` + `vocab/*.yaml` shards.
- Fast checks (seconds, cached): `pnpm --filter @aral/content qa [prefix…]`
  and `npx tsx scripts/review-units.mjs <prefix…> [--compact|--flags-only]`
  from `packages/content`. Both were written during this work; `qa` mirrors
  the compiler's exercise rules and adds cross-file id/audio-ref checks;
  `review-units` is the reviewer's one-line-per-exercise dump with
  mechanical flags.
- The compile (`pnpm content:build`) now runs `validateExercise` (it was
  defined but never called before) and shuffles `fill_blank` options.

## Where the previous coordinator's notes live

`C:\Users\Owner\.claude\projects\C--Users-Owner-Desktop-tagalog\memory\`
— `aral-content-qa-script.md`, `aral-content-agent-playbook.md`,
`aral-content-is-huge.md`, `aral-check-costs.md`, `windows-env-quirks.md`.
