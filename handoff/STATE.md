# State of the work, 2026-09-22 (after the rate-limit kill)

Legend: ✅ done and reviewed · 🟡 done, not yet reviewed · 🔴 incomplete ·
⚠️ needs a decision.

## Content — rounds 1 and 2 (all ✅)

48 new units, all reviewed line-by-line with fixes applied and re-verified:
grammar 453–458, culture 551–556, fluency 618–623, mastery 724–727 + 746–747
(round 1); foundations 085–090, everyday 184–189, out-and-about 278–283,
people-and-work 378–383 (round 2). Vocab shards: `grammar-453`,
`culture-551`, `fluency-618`, `mastery-724`, `foundations-085`,
`everyday-184`, `out-and-about-278`, `people-and-work-378`.

Course-wide fixes (✅, mechanical, verified by `qa`):
- 410 `options: ["a, b, c"]` collapsed lists in 76 units (lessons could not
  be finished — blocked the course at unit 041).
- 235 audio refs shared between different sentences (204 of them `listen`
  exercises speaking the wrong words); refs renamed to whole-phrase form.
- 1,588 `extra_words: ["a, b, c"]` collapsed lists in the same 76 units.
- 3 duplicate match tiles (423, 429, 542).
- Foundations 013–084 quality sweep: 23 length give-aways, 1 tile
  duplicate, 2 quotes-in-tiles (22 files).

## Content — round 3 (COMPLETED 2026-09-22, second session)

All round-3 authoring finished (461–464, 750–753, replacement 190
`expecting-a-baby`, 005–012 expanded) and every round-3 unit was reviewed
and fixed in place by three Opus reviewer agents (≈30 fixes across ~45
units; 749 reworked to stop duplicating 459/460). Final `qa`: **583
authored units, 3,544 lessons, 28,388 exercises, 1,255 vocab entries; no
problems**; 0 mechanical flags outside the accepted template lines in
001–012. The table below is the state at the interruption, kept for
history.

| Range | Files on disk | Parse/QA | Reviewed | Status |
|---|---|---|---|---|
| foundations 091–096 + `vocab/foundations-091` | 6 + shard | clean | 091–093 ✅ ; 094–096 🟡 (reviewer agent running) | ✅ collision resolved: 094 renamed to `inviting-someone` (`094-inviting-someone.yaml`, lesson ids `inviting-someone-N`) — it is a simpler tier than 180, kept. |
| everyday 190–195 + `vocab/everyday-190` | 191–195 + shard | clean | 🟡 (reviewer agent running) | ✅ collision resolved: `190-sending-money` deleted (duplicated 272 lesson for lesson); an Opus agent is writing a replacement 190 on a new everyday topic and pruning the shard. |
| out-and-about 284–289 + `vocab/out-and-about-284` | 6 + shard | clean | 🟡 | complete on disk (0 structural flags) |
| people-and-work 384–389 + `vocab/people-and-work-384` | 6 + shard | clean | 🟡 | complete on disk (0 structural flags) |
| grammar 459–464 (Fable) | 459, 460 only | clean | 🟡 | 🔴 461–464 not written; no `vocab/grammar-459` shard |
| mastery 748–753 (Fable) | 748, 749 only | clean (two unquoted match-pair values were fixed by the coordinator after the kill) | 🟡 | 🔴 write 750–753, no `vocab/mastery-748` shard; check 749 "feeling verbs" against grammar 459 "feelings with ma- verbs" for overlap |
| expand 001–012 to 6 lessons (Fable) | 001–004 expanded (6 lessons each) | clean | 🟡 | 🔴 005–012 still 3–4 lessons. Also fix mechanical flags in 001–012 (the agent may have done some). |
| sweep 013–084 (Opus) | 22 files edited | clean | ✅ | done |

Round-3 authors ran `qa` + `review-units --flags-only` themselves before
reporting where they finished; the killed ones did not, so run both.

## App — all ✅ (reviewed, typechecked, tested)

- Web: mistake recap + "Next lesson"; one-tap Practice (`PracticeLink`,
  `pickPracticeLesson`); phrasebook flashcards; number-key shortcuts;
  "Practice these (N)" mistakes round (`mistakeLesson`); course-map unit
  search (`search.ts`, `UnitSearch.tsx`) + section progress
  (`sectionProgress`).
- Mobile: chunked content loading via new API route `GET /content/web/*`
  (`apps/api/src/routes/content.ts`), disk cache + prefetch
  (`apps/mobile/src/lib/content.ts`); no longer requires the bundle;
  `pnpm-lock.yaml` resynced.
- Core: `session.missed`, `recap.ts`, `mistakes.ts`, `course.ts` additions,
  `search.ts`, `practice.ts`, `flashcards.ts` — 145/145 vitest.
- `tsc --noEmit` clean: core, web, mobile, api, content (last run after all
  edits).
- Docs updated: CLAUDE.md, README (numbers as of 547 units — now stale, see
  below), SPEC.md OFF-01, docs/AUTHORING.md, CHANGELOG.md.

## Pipeline status

- `course.yaml` `version: 6` (bumped; bump again only if content changes
  after a release — it has not been released).
- Last successful compile: 5,230 units (before rounds 2–3). `dist/` is that
  build — stale.
- Review files: 4,761 on disk; needs `reviews:generate` (idempotent, resumes)
  → 575 base units × 9 = 5,175 expected (more once 461–464, 750–753 land).
- `reviews:validate` currently fails only because generated files are
  missing for new units — expected until regenerated.

Current counts (qa, all parsing, only the two id collisions outstanding):
**575 authored units, 3,479 lessons, 27,865 exercises, 1,182 vocab entries** (will rise with the 8 missing units and the 005–012
expansion). README's "Course content status" says 547 — update at the end.

## Git

Nothing committed. `git status`: ~2,100 entries — the pre-existing 1.0.0
release work (README, api, web, core, CHANGELOG, Dockerfile, CI…) plus
everything above. See `COMMIT-PLAN.md`.
