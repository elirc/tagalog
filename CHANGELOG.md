# Changelog

## Unreleased

### Content (course v6)
- Units 001–012 — the first thing every learner meets — were the thinnest
  in the course at 3–5 lessons each; all twelve now have six lessons (+44
  lessons, ~350 exercises), appended so existing lesson ids and progress
  are untouched.
- 84 new hand-authored units (+756 review passes). Round three: foundations
  091–096 (at the pharmacy, asking permission, chores, inviting someone
  out, last week / next week, hundreds and thousands), everyday 190–195
  (expecting a baby, phone load, a storm at home, locking up, looking for
  things, staying the night), out-and-about 284–289 (optical shop, theme
  park, travelling with kids, a night out, visiting a patient, massage and
  spa), people-and-work 384–389 (in-laws, raising teenagers, caring for
  elderly parents, business trips, long-distance relationships, managing a
  team), grammar 459–464 (feelings with ma- verbs, naka-/nakaka-, becoming
  with maging, adjective affixes, likeness with parang, sarili and
  mag-isa), mastery 748–753 (muna/tuloy/ulit/man, feeling verbs in depth,
  distributive forms, pa- for direction and manner, spelling and hyphens,
  dates and times in writing). Round two: foundations
  085–090 (pets, birds and insects, plants, things you carry, how you feel,
  likes and dislikes), everyday 184–189 (trash and recycling, household
  pests, mending clothes, renting a place, at the vet, moving house),
  out-and-about 278–283 (expressways and tolls, car trouble, renting a
  motorbike, getting around on foot, print and copy shop, guards and bag
  checks), people-and-work 378–383 (performance reviews, training a new
  colleague, getting promoted, office celebrations, working students, class
  reunions). Round one: grammar 453–458
  (reciprocal, accidental and napa- verbs, quantifiers, indefinites, time and
  purpose clauses), culture 551–556 (pageants, names and nicknames, vlogs and
  podcasts, dubs and subtitles, hosting a program, spoken word and rap),
  fluency 618–623 (recounting a conversation, describing people and places,
  hesitating, comforting, breaking difficult news), mastery 724–727 and
  746–747 (Taglish verb aspect, Hokkien/Sanskrit/Malay loanwords, native vs
  borrowed doublets, contractions, sentence-final particles, stance markers).
  ~590 new vocabulary entries.
- Every new unit was reviewed line by line (Tagalog, translation fidelity,
  distractor ambiguity, hedging of usage claims) with fixes applied before
  merge; the tooling below now catches the mechanical part of that review.
- Fixed 410 fill-in-the-blank exercises in 76 units whose `options` had
  collapsed into a single string, leaving one un-gradeable button — those
  lessons could not be completed, which blocked the course at unit 41.
- Fixed 235 audio references that were shared between different sentences,
  so the clip (or TTS) spoke the wrong words — 204 of them in listening
  exercises, where the learner was graded against text they never heard.
- Fixed 1,588 word banks in the same 76 units whose `extra_words` had
  collapsed the same way — the learner saw one tile reading "small, table,
  cheap" instead of three decoys. `qa` now flags any collapsed list.
- Fill-in-the-blank options are now shuffled at compile time; the answer
  was listed first in every one of the course's 4,219 option lists.
- Quality sweep of foundations 013–084: 23 multiple-choice answers that
  could be picked by length alone, plus stray tile duplicates and quotes.
- Three match exercises with duplicate tiles.

### Web
- End of lesson: a "Worth another look" recap of the exercises missed this
  run (tap to hear the Tagalog), and a "Next lesson" button that goes
  straight to the following lesson in course order.
- One-tap practice: a `Practice · +1 ❤️` link on the course map and on the
  out-of-hearts screen picks a completed lesson, weighted toward the ones
  finished longest ago and varying day to day.
- Phrasebook flashcards: a Browse / Flashcards toggle on `/words`, rounds
  of 10/20/40 drawn from the current search, "Again" / "Got it" grading with
  missed cards recycled, and a round summary.
- Number keys 1–9 pick options in choice and fill-in-the-blank exercises;
  key caps show only on devices with a hover-capable pointer.
- "Practice these (N)": a no-stakes replay of just the exercises missed in
  a run, straight from the recap — no hearts, no XP, no events.
- Find a unit: a search box on the course map matches unit titles across
  all 8 sections (loads the section stubs only when you type), and section
  tabs now show units finished / total with a progress fill.

### Mobile
- No longer bundles the 60 MB course. Fetches the same chunk tree as the
  web app from the API (`GET /content/web/*`, new), caches every chunk on
  device with `expo-file-system`, prefetches the current section and next
  units, and prunes old versions after a new index is live. The `bundle`
  key-value row is deleted on upgrade. OFF-01 revised in SPEC.md.

### API
- `GET /content/web/*` serves `dist/web` chunks with a strict path guard;
  `index.json` revalidates every 60 s, everything else is immutable.

### Core
- `SessionState.missed` + `sessionRecap`, `mistakeLesson`, `nextLessonId`,
  `sectionProgress`, `matchUnits`/`normalizeForSearch`, `pickPracticeLesson`,
  and a `flashcards` deck state machine — all unit tested.

### Content tooling
- `pnpm --filter @aral/content qa [prefix…]`: a seconds-fast QA pass over
  authored units and vocab that mirrors the compiler's exercise rules, checks
  ids across files, and flags audio references reused for different text.
- `scripts/review-units.mjs <prefix…> [--compact|--flags-only]`: the
  reviewer's one-line-per-exercise dump with mechanical flags (answers that
  give themselves away by length, extra words that duplicate a tile, quotes
  inside tiled answers, over-long answers, sentences reused across lessons).
- The compiler now runs its per-exercise validation (it was defined but never
  called) and refuses to build the option/distractor/blank mistakes above.

## 1.0.0 — 2026-09-16

First production release.

### Web
- Course map and lesson routes show skeleton placeholders while chunks load
  instead of a bare "Loading…" line.
- Quitting a lesson mid-way asks for confirmation inline (no browser dialog).
- The active section tab scrolls into view on arrival.
- Consistent keyboard focus ring, skip-to-content link, `type="button"` on
  every non-submit button, ARIA groups on exercise option lists.
- Tap-the-words shows a placeholder in the empty answer strip.
- Filipino TTS voice is picked reliably on first tap (voices are primed at
  load; Chrome populates them asynchronously).
- Network failures on login/register read "Can't reach the server" instead of
  a raw `Failed to fetch`; rate-limit responses get a human message.
- Logging out flushes any unsynced progress to the API first (best-effort)
  instead of silently discarding the outbox.
- Installable: web manifest, theme-color, Apple web-app meta; `robots.txt`.
- Route error boundary and a styled 404.
- Security headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`), `poweredByHeader` off, React strict mode.

### Core
- `seededShuffle` / `stringSeed` (stable option ordering; was duplicated in
  two views) and day-key helpers `dayKeyMinus`, `weekdayOf`, `lastNDays`,
  `parseDayKey` (were private to the stats page). Both unit-tested.

### API
- `TRUST_PROXY=1` for correct rate limiting behind a PaaS router.
- `LOG_LEVEL` (defaults to `warn` outside development).
- `/ready` readiness probe that checks the database.
- `apps/api/Dockerfile` (multi-stage; compiles the course at image build).

### Repo
- GitHub Actions CI: core + content tests, typecheck, web build, with the
  compiled course cached on its sources.
