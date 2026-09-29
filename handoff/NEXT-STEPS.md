# Next steps, in order

**Status 2026-09-22 (end of second session): steps 0–4 are DONE.** All 583
units authored, reviewed and QA-clean ("no problems"); docs/README/
CHANGELOG already carry the final counts (583 / 3,544 / 28,388 / 1,255).
Code (core/web/mobile/api/content) was typecheck- and test-clean after the
last code edit and no code has changed since. **Only steps 5, 6 (the web
build), and 8 remain** — and step 5 has been killed three times by the
low-memory guard (0.3–0.9 GB free). Free memory first (close VS Code /
Chrome / ChatGPT, or launch with `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1`),
then run step 5 as written; the generator is idempotent and `dist/` is
untouched until the compile succeeds.

All commands from the repo root unless stated. `pc` = `packages/content`.

## 0. Sanity (2 min)

```powershell
cd packages/content
npx tsx scripts/qa-units.mjs            # expect: 14 problems, all from the two id collisions
git -C ../.. status --porcelain | Measure-Object   # ~2,100 entries, nothing committed
```

## 1. Resolve the two id collisions (⚠️ decision)

- `units/094-making-plans.yaml` vs `units/180-making-plans.yaml` (existing,
  everyday). Read both. 094 is beginner-level "libre ka ba / tara / sa
  susunod na lang". If it is a genuine simpler tier, rename: `id:
  simple-plans` (or similar), every lesson id `simple-plans-N`, filename
  `094-simple-plans.yaml`, and its entries in `vocab/foundations-091.yaml`
  if any reference the unit. If it merely duplicates 180, delete it and
  have the author write a different unit.
- `units/190-sending-money.yaml` vs `units/272-sending-money.yaml`
  (existing, out-and-about remittance). Same procedure.

## 2. (done) 748 / 749 YAML

Already fixed — both parse and pass `qa`. Still unreviewed (🟡).

## 3. Finish the interrupted authoring (spawn 3 agents, not 8)

Use `agent-briefs/content-author.md` as the prompt body; the per-task
blocks at the bottom of that file give each agent its range, what already
exists, and what to resume. Tasks:

1. **Grammar 461–464 + `vocab/grammar-459.yaml`** (Fable or Opus; 459–460
   exist — read them first so topics don't repeat).
2. **Mastery 750–753 + `vocab/mastery-748.yaml`** (748–749 exist).
3. **Expand 005–012 to six lessons** (001–004 done; read one of them to
   match what was added). This edits existing files — nothing else may
   touch 005–012 meanwhile.

Spawn with `subagent_type: general-purpose`; `model: opus` for Opus, omit
`model` for Fable. They must not run builds/generate; they run `qa` and
`review-units --flags-only` on their own ranges.

## 4. Review everything marked 🟡 in STATE.md

Method in `REVIEW-METHOD.md`. Ranges: 094–096, 190–195, 284–289, 384–389,
459–460, 001–004 (new lessons only), then the three new batches. Send fixes
back to the authoring agent with `SendMessage` (example in
`agent-briefs/review-fix-message.md`); for units whose agent is gone, fix
directly or spawn a small fixer.

## 5. Final content pipeline (heavy — run alone, one at a time)

```powershell
cd packages/content
npx tsx scripts/qa-units.mjs                       # must print "no problems"
npx tsx scripts/generate-spaced-reviews.mjs        # ~16 min; idempotent, resumes
cd ../..
pnpm content:build                                 # ~10–27 min; needs ~1.5 GB free
cd packages/content
node scripts/validate-web-chunks.mjs               # "✓ dist/web v6 consistent: …"
npx tsx scripts/validate-spaced-reviews.ts         # "Validated N review units …"
```

If the harness kills a step for memory: it is safe to rerun (generate
resumes; the compile writes `dist` only at the end). Ask the user to close
VS Code/Chrome/ChatGPT, or relaunch with
`CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1`.

## 6. Code verification (fast) + web build (heavy)

```powershell
cd packages/core;  npx tsc --noEmit; npx vitest run      # 145+ tests
cd ../../apps/web; npx tsc --noEmit
cd ../mobile;      npx tsc --noEmit
cd ../api;         npx tsc --noEmit
cd ../../packages/content; npx tsc --noEmit
cd ../../; pnpm --filter @aral/web build                 # a few min; predev/prebuild syncs dist/web → public/content
```

## 7. Numbers + changelog

Update README "Course content status" (authored units / lessons /
exercises from the final `qa` line; compiled = ×10), the `~N MB (N units…)`
line, CLAUDE.md's unit count, and CHANGELOG "Content (course v6)" with the
round-3 units and the 001–012 expansion. Update
`docs/AUTHORING.md` only if the authoring rules changed.

## 8. Commit (see COMMIT-PLAN.md) — only if the user asks

Project convention: commit only when asked. The user has not asked yet.

## Optional follow-ups (not required for "done")

- Fluency has a 4-slot gap at 624–627 and room at 646–700; culture at
  557–600; every section has slots — the pattern for another round is in
  the memory file `aral-content-agent-playbook.md`.
- `accept:` lists with commas are genuine sentences — do NOT split them.
- Existing learners: units inserted mid-section and lessons appended to
  001–012 move the "current unit" back for anyone already past that point
  (progress is a prefix; `resolveLesson` locks later lessons until the new
  ones are done). Acceptable five days into 1.0; mention in release notes.
