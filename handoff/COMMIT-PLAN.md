# Suggested commits (only when the user asks)

The working tree holds two unrelated bodies of work. Keep them apart.
Generated `review-*.yaml` files go with the content commit that caused
them (regenerate first so they are consistent). Attribution line for
commits made by Claude in this session:
`Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.

1. **Pre-existing 1.0.0 release work** (was already uncommitted at session
   start; not authored in this session): README, CHANGELOG 1.0.0 section,
   apps/api (env, ready probe, Dockerfile), apps/web (error/not-found,
   manifest, robots, headers, ui/, QuitLessonButton, ExercisePrompt,
   audio/progress changes), packages/core dates.ts + shuffle.ts, .github/,
   .dockerignore, package.json changes. Suggested message: the CHANGELOG
   1.0.0 section is the summary.
2. **content: fix collapsed option/extra-word lists and reused audio refs**
   — the 76 repaired units, compile.ts (validateExercise wired, options
   shuffled), qa-units.mjs, review-units.mjs, AUTHORING.md, the three
   duplicate-tile fixes, foundations 013–084 sweep.
3. **content: 72+ new units (rounds 1–3) and the 001–012 expansion** — new
   `NNN-*.yaml`, new vocab shards, `course.yaml` version 6, regenerated
   `review-*.yaml`, README/CLAUDE.md counts, CHANGELOG content section.
4. **web: lesson flow, practice, flashcards, search** — core additions
   (session.missed, recap, mistakes, practice, flashcards, search,
   course.ts helpers + tests), the web components, globals.css blocks,
   CHANGELOG web/core sections.
5. **mobile+api: chunked content loading** — apps/mobile rewrite,
   apps/api content route, pnpm-lock, SPEC.md OFF-01, CLAUDE.md build-order
   note, CHANGELOG mobile/api sections.

Commit 2 must precede 3 (3's review files were generated from repaired
sources). 4 and 5 are independent of each other.
