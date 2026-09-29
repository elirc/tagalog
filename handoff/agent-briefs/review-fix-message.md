# Example fix message sent back to an authoring agent

Sent with `SendMessage` to the agent's id (from the Agent tool result).
Numbered, cites `unit Lx.y` (lesson.exercise, 1-based), gives the
replacement, says what to do with audio refs / extra_words, and lists what
needs no change.

---

Review of units 551–556 is done: good work overall, natural Tagalog and
well-hedged claims. Please make these fixes in your six files (and the
vocab shard if a changed word is listed there), then re-run
`npx tsx scripts/qa-units.mjs 551 552 553 554 555 556` until clean and
report back briefly.

LANGUAGE FIXES
1. 551 L6.5 fill_blank "___ ko lang napanood ang ganitong programa." — the
   distractor "Kagabi" produces the most natural sentence. Change the
   sentence to "___ kong nanood ng ganitong programa." (translation: "It is
   my first time watching this kind of program."), answer/options
   unchanged. Rename the audio ref if this exercise has one so ref and text
   still match.
2. 555 L3.1 match: "pagkilala = introduction" is wrong (pagkilala =
   recognition). Use "pagpapakilala = introduction". Fix the vocab shard
   too if it lists pagkilala with that gloss.
3. 556 L2.2 "Magpapalista ka muna bago magbigkas" — the actor-focus verb is
   "bumigkas".

EXERCISE-DESIGN FIXES
4. 552 L4.3 E>T "Thank you, Ate." => "Salamat po, Ate." — nothing in the
   English signals "po". Add accept: ["Salamat, Ate."].
5. Length give-aways — the correct answer is roughly twice as long as
   every distractor: lengthen the distractors (keep them clearly wrong) or
   tighten the answer in 551 L1.3, 553 L3.8, 554 L4.2.

No change needed on the items you flagged yourself (…) — fine as hedged.
Same hard limits as before: only your own files; no builds, no
reviews:generate, no git writes.
