# Course authoring guide (English to Tagalog)

Course sources live in `packages/content/course/en-tl`. The compiler validates
the YAML and writes the versioned runtime bundle to `packages/content/dist`.

## Files and ordering

- Put each authored unit in `units/NNN-slug.yaml`. Filenames determine course
  order, so use a zero-padded numeric prefix.
- Do not edit `units/review-*.yaml` by hand. They are generated from the
  numbered source units.
- Put shared vocabulary in `vocab.yaml`. Optional files in `vocab/*.yaml` are
  merged in filename order. Vocabulary IDs must be unique across all shards.
- A unit's `section` must match an ID declared in `course.yaml`.

Each section owns a hundred-wide block of prefixes, so a new unit can be
slotted next to its neighbours without renumbering the rest:

| Block | Section |
| --- | --- |
| 001-100 | foundations |
| 101-200 | everyday |
| 201-300 | out-and-about |
| 301-400 | people-and-work |
| 401-500 | grammar-core |
| 501-600 | culture-and-media |
| 601-700 | fluency |
| 701-800 | mastery |

## Unit shape

```yaml
id: daily-routine
title: Daily routine
section: everyday
description: Describe a typical day from waking up to going to bed.
tip: >-
  Use "tuwing" or "araw-araw" for habits and "pagkatapos" to order events.
lessons:
  - id: daily-routine-1
    title: Waking up
    xp: 10
    exercises: []
```

Unit, lesson, exercise, section, and vocabulary IDs must be unique in their
respective namespaces. The compiler assigns `<lesson-id>-ex<N>` when an
exercise omits its ID.

## Exercise types

Choice:

```yaml
- type: choice
  prompt: "'Gising na ako' means..."
  answer: I'm awake now
  distractors: [I'm sleepy, I'm going to bed, I woke him up]
  audio: gising_na_ako
  audio_text: Gising na ako
  hint: '"Na" marks a change of state.'
```

Provide exactly three unique distractors, none of which repeats the answer. Add `audio_text`
when a choice has audio because the compiler cannot infer which language the
answer uses.

Translation, in either direction:

```yaml
- type: translate
  prompt_tl: Gumigising ako nang alas-sais.
  answer_en: I wake up at six.
  accept: [I get up at six.]
  extra_words: [sleep, seven]
  audio: gumigising_ako

- type: translate
  prompt_en: I wake up at six.
  answer_tl: Gumigising ako nang alas-sais.
  extra_words: [natutulog, pito]
  grading: { ng_nang: true }
```

Use exactly one direction: `prompt_tl` with `answer_en`, or `prompt_en` with
`answer_tl`.

Listening:

```yaml
- type: listen
  audio: gumigising_ako
  answer_tl: Gumigising ako
  accept: [Gumigising ako.]
  extra_words: [natutulog, siya]
```

Matching:

```yaml
- type: match
  pairs:
    - { tl: gumising, en: to wake up }
    - { tl: matulog, en: to sleep }
    - { tl: maligo, en: to bathe }
```

Both sides of the match list must be unique.

Fill in the blank:

```yaml
- type: fill_blank
  sentence: "___ ako nang alas-sais."
  translation: I wake up at six.
  answer: Gumigising
  options: [Gumigising, Natutulog, Kumakain]
  audio: gumigising_ako
```

The sentence must contain exactly one `___`. If `options` is present, it must
contain the answer and have no duplicates. Write it as a real YAML list —
`options: [a, b, c]`, not `options: ["a, b, c"]`, which is one string and
leaves the learner a single button that never grades as correct. The compiler
shuffles the options, so listing the answer first is fine.

## Writing standard

- Teach current, natural Tagalog. Mark formal, regional, colloquial, or
  Taglish forms when that distinction matters.
- Check verb aspect, focus, markers, linkers, and word order. Do not explain a
  preference as an absolute grammar rule when usage varies.
- Avoid cultural stereotypes and claims about what all Filipinos do. State
  the setting or region, and note meaningful variation.
- Keep hints short and factual. Use examples instead of slogans or metaphors.
- Add accepted answers only when they are genuinely equivalent. Do not make a
  wrong aspect or changed meaning pass merely to be permissive.
- Use `grading.ng_nang` only when accepting an `ng`/`nang` mix-up is intended,
  and `grading.hyphens` only when missing hyphens should be tolerated.

## Audio

An `audio` value is a snake-case reference such as `gumigising_ako`. Missing
MP3 files fall back to target-language text-to-speech when spoken text is
available. Reuse a reference only when the spoken phrase is the same: the
compiler keeps the first text it sees for a reference, so a reference reused
for a different sentence makes the later exercise speak the earlier one. Name
references after the whole phrase (`umuuwi_ako_nang_alas_sais_ng_gabi`, not
`umuuwi_ako`) and `qa-units` will flag any that collide.

## Vocabulary shape

```yaml
- id: gumising
  lemma: gumising
  translation: to wake up
  audio: gumising
  notes: 'Root: gising.'
```

Use `notes` for concise register, morphology, etymology, or false-friend
guidance. Avoid trivia that does not help the learner use the word.

## Generate and verify

While writing, check your units without the ten-minute course build:

```text
pnpm --filter @aral/content qa            # every authored unit and vocab file
pnpm --filter @aral/content qa 618 619    # report only these prefixes
```

It applies the compiler's per-exercise rules (distractors, blanks, options,
match pairs, translate direction), checks unit/lesson/vocab ids across files,
and flags audio references reused for different text. The first run parses
everything (a few minutes); later runs reuse a cache and take seconds.

After changing a numbered unit, regenerate its review derivatives and build:

```text
pnpm --filter @aral/content reviews:generate
pnpm content:build
pnpm --filter @aral/content reviews:validate
```

The generator owns all `review-*.yaml` files. The build checks schemas,
translation direction, blank count, answer choices, match pairs, section
references, and duplicate IDs.
