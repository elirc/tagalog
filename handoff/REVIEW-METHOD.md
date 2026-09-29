# How the content review was done (and what it caught)

The review, not the writing, is the bottleneck. This is the method that
made 48 units reviewable in one session.

## 1. Read the dump, not the YAML

```powershell
cd packages/content
npx tsx scripts/review-units.mjs 284 285 286 --compact
```

One line per exercise: `C:` choice (prompt -> answer | x: distractors),
`T>E`/`E>T` translate (prompt => answer | acc | xw: extra words), `FB` fill
blank (sentence (translation) = answer | opts), `M:` match, `Li:` listen.
`--compact` drops match/listen rows. Three units per call keeps the output
readable. It ends with mechanical flags — clear all of those first.

## 2. What to check, in priority order

1. **Wrong Tagalog** — focus/aspect (habitual after tuwing/madalas/palagi =
   ongoing form), ng/nang, ang/ng/sa, linker (-ng/na), enclitic order (ko
   siya…; `may` cannot host `ba` → `mayroon ba`), po placement, actor-focus
   vs object-focus verb choice (`bumigkas` not `magbigkas`), infinitive
   after `para`/`bago`.
2. **Translation mismatch** — English that drops a clause, changes aspect,
   or adds "po" with no cue in the source (add an `accept`).
3. **Ambiguous exercises** — a distractor that is also correct; a
   fill_blank where two options fit; a choice answer that is the only
   long option.
4. **Usage/etymology claims** in tips and hints — must be standard and
   hedged ("commonly", "many speakers", "in Metro Manila"). No named real
   people/brands, no "all Filipinos".
5. **Tile mechanics** — quotes/dashes inside tiled answers, >12 tiles,
   extra_words duplicating a tile, fronted word order as the only
   accepted form (make neutral canonical, fronted in `accept`).

## 3. Verify before "correcting"

Check a dictionary before overruling an author on a word you are unsure of.
Two retractions were needed: `matuto` ("to learn") and `langgamin` ("to be
infested with ants") are both standard — the author's original was right.
Sources that worked: tagalog.com, tagaloglang.com, pinoydictionary.com.

## 4. Send fixes back to the same agent

`SendMessage` to the author's agent id with a numbered list (see
`agent-briefs/review-fix-message.md`). Number items, cite `unit Lx.y`,
give the replacement sentence, say what to do with audio refs and
extra_words, and list what needs NO change so the agent doesn't over-edit.
Ask for a one-line report and the final `qa` line. Each round of fixes took
an agent ~3–10 minutes.

## 5. Typical density

Round 1 (no lessons in the brief): ~60 fixes across 24 units, dominated by
length give-aways. Rounds 2–3 (lessons baked into the brief + flags check
required before reporting): 9 fixes across 24 units; several batches
needed zero. Expect the 🟡 round-3 batches to need 0–3 fixes each.
