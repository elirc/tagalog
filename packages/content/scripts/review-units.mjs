// Reviewer's view of authored units: one compact line per exercise, plus
// mechanical flags that the schema and the compiler cannot see (answers that
// give themselves away by length, extra words that duplicate a tile, tiled
// answers with quote marks or too many tiles, a sentence reused across
// lessons). Reads like a script, not like YAML — that is the point.
//
//   pnpm --filter @aral/content exec tsx scripts/review-units.mjs 618 619            # full dump
//   pnpm --filter @aral/content exec tsx scripts/review-units.mjs 618 --compact      # no match/listen rows
//   pnpm --filter @aral/content exec tsx scripts/review-units.mjs 0 --flags-only     # every unit, flags only
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, "..", "course", "en-tl", "units");
const args = process.argv.slice(2);
const flagsOnly = args.includes("--flags-only");
const compact = args.includes("--compact");
const prefixes = args.filter((a) => !a.startsWith("--"));
if (prefixes.length === 0) {
  console.error("usage: review-units.mjs <unit prefix>… [--compact] [--flags-only]");
  process.exit(2);
}

/** same tokenisation as `words` in src/compile.ts */
const words = (s) => s.replace(/[.,!?¡¿;:]/g, "").split(/\s+/).filter(Boolean);
const low = (s) => s.toLocaleLowerCase();
const flags = [];

const files = readdirSync(dir)
  .filter((f) => /^\d{3}-.*\.yaml$/.test(f) && prefixes.some((p) => f.startsWith(p)))
  .sort();

for (const file of files) {
  const u = parse(readFileSync(join(dir, file), "utf8"));
  const out = [
    `\n##### ${file} — ${u.title} [${u.section}]`,
    `desc: ${u.description}`,
    `tip: ${String(u.tip).replace(/\s+/g, " ")}`,
  ];
  const seenSentences = new Map();
  if (u.lessons.length !== 6) flags.push(`${file}: ${u.lessons.length} lessons (expected 6)`);

  u.lessons.forEach((l, li) => {
    out.push(`--- L${li + 1} ${l.id} "${l.title}" xp${l.xp}`);
    if (l.exercises.length !== 8) flags.push(`${file} L${li + 1}: ${l.exercises.length} exercises (expected 8)`);
    const types = new Set(l.exercises.map((e) => e.type));
    for (const t of ["match", "choice", "translate", "fill_blank", "listen"])
      if (!types.has(t)) flags.push(`${file} L${li + 1}: no ${t} exercise`);
    const dirs = new Set(
      l.exercises.filter((e) => e.type === "translate").map((e) => (e.prompt_tl ? "tl>en" : "en>tl")),
    );
    if (dirs.size < 2) flags.push(`${file} L${li + 1}: translate only in one direction`);

    l.exercises.forEach((e, ei) => {
      const at = `${file} L${li + 1}.${ei + 1}`;
      const flag = (m) => flags.push(`${at} (${e.type}): ${m}`);
      const hint = e.hint ? ` | hint: ${e.hint}` : "";
      const remember = (s) => {
        const k = low(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
        if (seenSentences.has(k) && seenSentences.get(k) !== `L${li + 1}`)
          flag(`sentence also used in ${seenSentences.get(k)}: "${s}"`);
        else seenSentences.set(k, `L${li + 1}`);
      };
      const tileChecks = (answer, extra) => {
        const tiles = new Set(words(answer).map(low));
        for (const x of extra ?? []) if (tiles.has(low(x))) flag(`extra word "${x}" is already a tile in the answer`);
        if (!extra?.length && !e.word_bank) flag("no extra_words: the bank is exactly the answer");
        if (/["“”—–]/.test(answer)) flag("quote mark or dash inside a tiled answer (becomes part of a tile)");
        if (words(answer).length > 14) flag(`${words(answer).length}-tile answer is long`);
      };

      switch (e.type) {
        case "match":
          out.push(`${li + 1}.${ei + 1} M: ${e.pairs.map((p) => `${p.tl} = ${p.en}`).join(" ; ")}${hint}`);
          if (e.pairs.length < 3) flag(`only ${e.pairs.length} pairs`);
          break;
        case "choice": {
          out.push(
            `${li + 1}.${ei + 1} C: ${e.prompt} -> ${e.answer} | x: ${e.distractors.join(" / ")}` +
              `${e.audio_text ? ` | say: ${e.audio_text}` : ""}${hint}`,
          );
          const longest = Math.max(...e.distractors.map((d) => d.length));
          if (e.answer.length > 25 && e.answer.length > longest * 1.8)
            flag(`answer is much longer than every distractor (${e.answer.length} vs ${longest}) — length gives it away`);
          break;
        }
        case "translate": {
          const toEn = Boolean(e.prompt_tl);
          const prompt = toEn ? e.prompt_tl : e.prompt_en;
          const answer = toEn ? e.answer_en : e.answer_tl;
          out.push(
            `${li + 1}.${ei + 1} ${toEn ? "T>E" : "E>T"}: ${prompt} => ${answer}` +
              `${e.accept ? ` | acc: ${e.accept.join(" // ")}` : ""} | xw: ${(e.extra_words ?? []).join(", ")}${hint}`,
          );
          if (toEn) remember(prompt);
          tileChecks(answer, e.extra_words);
          break;
        }
        case "listen":
          out.push(
            `${li + 1}.${ei + 1} Li: ${e.answer_tl}${e.audio_text ? ` | say: ${e.audio_text}` : ""}` +
              `${e.accept ? ` | acc: ${e.accept.join(" // ")}` : ""} | xw: ${(e.extra_words ?? []).join(", ")}${hint}`,
          );
          tileChecks(e.answer_tl, e.extra_words);
          break;
        case "fill_blank":
          out.push(
            `${li + 1}.${ei + 1} FB: ${e.sentence} (${e.translation ?? "NO TRANSLATION"}) = ${e.answer}` +
              `${e.options ? ` | opts: ${e.options.join(", ")}` : " | typed"}${e.accept ? ` | acc: ${e.accept.join(" // ")}` : ""}${hint}`,
          );
          if (!e.translation) flag("no translation");
          if (e.options && e.options.length < 3) flag(`only ${e.options.length} options`);
          break;
      }
    });
  });

  if (!flagsOnly) console.log((compact ? out.filter((l) => !/^\d\.\d (M|Li):/.test(l)) : out).join("\n"));
}

console.log(`\n===== ${flags.length} mechanical flags =====`);
for (const f of flags) console.log("  " + f);
