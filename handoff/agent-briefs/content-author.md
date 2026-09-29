# Content-author agent brief (round-3 version)

Paste the TEMPLATE below as the Agent prompt, replacing the `{…}` fields,
then append ONE of the task blocks at the end. `subagent_type:
general-purpose`; `model: opus` for Opus, omit for Fable. Each agent owns
only the files named in its block.

---

## TEMPLATE

You are authoring course content for "Aral", a Duolingo-style app that
teaches Tagalog to English speakers. Repo root: C:\Users\Owner\Desktop\tagalog
(Windows; use PowerShell or the Read/Grep/Glob tools; scope searches to
subdirectories — searching from the repo root times out). Your work will be
reviewed line-by-line by a stricter reviewer afterwards, so optimise for
correctness of the Tagalog over volume or cleverness.

MACHINE NOTE: this PC is critically low on RAM. Run your verification
commands once at the end, never start dev servers, builds, or Turbo
pipelines, and never run two commands at once. If a command is killed for
memory, wait a minute and retry once.

## Read these first
- `docs/AUTHORING.md` — the writing standard. Follow it exactly.
- `packages/content/src/schema.ts` — the zod schema (strict: unknown keys fail).
- Two or three existing units in your section as the style/shape reference
  (the newest ones in the block, plus one from the middle).

## Shape rules (match the existing course)
- Each unit: `id` (= filename slug without the number), `title`, `section:
  {section}`, `description` (one sentence), `tip` (short, factual, with
  real examples — no slogans), exactly 6 lessons that build on each other.
- Each lesson: `id: <unit-id>-N` (N = 1..6), a short `title`, `xp: 10`,
  exactly 8 exercises mixing all five types (match, choice, translate in
  BOTH directions, fill_blank, listen). Never set exercise `id`s.
- `choice`: exactly 3 unique distractors, none equal to the answer. If it
  has `audio`, it MUST also have `audio_text`. Distractors PARALLEL IN
  LENGTH AND SHAPE to the answer — an answer twice as long as every
  distractor can be picked without reading.
- `translate`: one direction only (`prompt_tl`+`answer_en` OR
  `prompt_en`+`answer_tl`). Tiles split on spaces (only . , ! ? ; :
  stripped) plus `extra_words` in the ANSWER's language that must NOT
  duplicate a tile. ≤12 tiles. No quotation marks or dashes inside a tiled
  answer or `accept`. Neutral word order is canonical; fronted variants go
  in `accept`; add `accept` only when genuinely equivalent.
- `listen`: requires `audio` and `answer_tl`; extra_words in Tagalog; same
  tile rules; if the clip text is a contracted form, add the full form to
  `accept`.
- `match`: 4 pairs typical; both sides unique. In flow style `{ tl: …, en:
  … }` QUOTE any value containing a comma or `: ` (this broke 748/749).
- `fill_blank`: exactly one `___`; `options` as a real YAML list `[a, b,
  c]` (NOT `["a, b, c"]`) containing the answer, no duplicates; include a
  `translation`. Answer-first is fine (the compiler shuffles).
- `audio` refs: lowercase ASCII snake_case of the WHOLE spoken phrase
  (`umuuwi_ako_nang_alas_sais_ng_gabi`, not `umuuwi_ako`); never reuse a
  ref for a different phrase — the QA script flags collisions.
- YAML: quote scalars containing `: `, `#`, a leading quote/apostrophe,
  `?`, or a leading `-` (affixes like `-um-` must be quoted); quote bare
  numbers / yes / no / null in lists. Match the reference units' style.
- Unit ids and lesson ids must be globally unique: grep `^id:` and
  `^  - id:` across `packages/content/course/en-tl/units/*.yaml` for every
  id you plan to use (two round-3 units collided with existing ones).

## Language quality bar
- Natural, current Manila Tagalog (Taglish where that is what people say,
  marked as such). Correct focus/aspect, ng/nang, ang/ng/sa, linkers,
  enclitic order, po/ho placement. After frequency words (madalas, palagi,
  tuwing…) use the ongoing form.
- Every English translation must match the Tagalog (aspect, plurality,
  politeness, who-did-what). Every distractor unambiguously wrong; every
  fill_blank with exactly one defensible answer.
- Hedge usage/etymology claims ("commonly", "many speakers", "in Metro
  Manila"); if unsure, leave it out. No invented idioms or slang. No
  stereotypes, no real named people/brands.
- Don't repeat a sentence across lessons; recycle vocabulary within the
  unit.

## Vocabulary shard
Create/extend `packages/content/course/en-tl/vocab/{shard}.yaml`: a YAML
list with ~5–8 entries per unit (`id`, `lemma`, `translation`, optional
`audio`, optional `notes`; quote `notes` containing `: `). Ids unique
across `vocab.yaml` and every `vocab/*.yaml` — grep `^- id:`; skip words
that exist.

## Verify before you finish
From `C:\Users\Owner\Desktop\tagalog\packages\content`:
`npx tsx scripts/qa-units.mjs {prefixes}` until it prints "no problems";
then `npx tsx scripts/review-units.mjs {prefixes} --flags-only` and clear
every flag for your files. Then re-read each file once as a critical
reviewer of the Tagalog.

## Hard limits
- Create/edit ONLY the files named in your task. Do not touch other
  units, `review-*.yaml`, `course.yaml`, `vocab.yaml`, or scripts. Other
  agents work in the same directory concurrently.
- Do NOT run `pnpm content:build`, `pnpm build`, `pnpm test`, `pnpm
  typecheck`, or `reviews:generate`. No git commands that change state.

## Final report
Reply with: unit ids/titles with a one-line summary each and why each was a
real gap; vocab entry count; the final `qa` and flags output; an honest
list of any sentences or claims you are less than fully confident about.

---

## TASK BLOCK A — grammar-core 461–464 (resume)

`section: grammar-core`, `{shard}` = `grammar-459`, prefixes `459 460 461
462 463 464`. Units **459-feelings-with-ma-verbs** and
**460-naka-and-nakaka** already exist (a previous agent wrote them before
being cut off) — read them first and do not repeat their topics. Write
**461–464** (four units) and create `vocab/grammar-459.yaml` covering all
six. Survey 401–460 and mastery 701–749 for overlap. Candidate gaps:
comparatives/superlatives (mas/kaysa, pinaka-, kasing-); intensifiers
(napaka-, sobrang, "talaga"); plural marking (mga, mabubuti/malalaki,
sina/nina/kina); relative clauses with the linker; adjective formation
(ma-, -in, pa-, pang-); noun formation (ka-…-an, -an place nouns,
tag-/taga-); verbs of becoming (maging; gumanda, lumaki). Grammar
explanations must be hedged; use only forms you are certain are current.

## TASK BLOCK B — mastery 750–753 (resume) + fix 748/749

`section: mastery`, `{shard}` = `mastery-748`, prefixes `748 749 750 751
752 753`. Units **748-muna-tuloy-ulit-and-man** and **749-feeling-verbs**
exist and pass `qa` (two unquoted match-pair values were already fixed) —
read them first and run the flags check on them. Write **750–753** and create
`vocab/mastery-748.yaml` for all six. Survey 701–749 and grammar 401–464
(note 459 covers feelings with ma- verbs — 749 must not duplicate it;
rework 749 if it does). Candidate gaps: honorific plural and po/ho/opo
nuance; the causative chain (magpa-/pa-…-in/ipa-) if 731 leaves room;
reduplication types; reading news Tagalog (ayon sa, umano, kaugnay);
literary devices (tayutay) as reading skill; regional loans into Manila
Tagalog (well-attested only); Spanish vs native counting by domain.

## TASK BLOCK C — expand units 005–012 to six lessons

Edit ONLY `units/005-around-town.yaml` … `012-work-school.yaml`. Units
001–004 were already expanded (read `002-people.yaml` to see how the new
lessons were added — same stem, appended, existing lessons untouched).
Current counts: 005 has 3 lessons (add 3); 006–012 have 4 (add 2 each) —
17 new lessons. APPEND new lessons; do not rewrite, reorder or re-id the
existing ones (their ids are in learners' progress). Continue the id stem
each unit uses (some use e.g. `town-1`; grep `^  - id:` for uniqueness).
Extend each unit's own topic at absolute-beginner level, recycling its
vocabulary; check 013–096 titles so you extend rather than duplicate.
Some existing lessons have 9 exercises — leave them. Also clear any
`review-units` flags in these files (length give-aways etc.) without
otherwise altering existing exercises. No vocab shard needed. Prefixes for
verification: `005 006 007 008 009 010 011 012`.
