import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { unitSchema } from "../src/schema.ts";

/**
 * Materialize nine extra retrieval passes for every hand-authored unit.
 *
 * The generated files deliberately live beside authored units because the
 * content compiler discovers `units/*.yaml`. Their `review-` prefix keeps
 * them in a separate namespace so this script never overwrites a source unit
 * or work being done by another author.
 *
 * Run from anywhere with:
 *   pnpm --filter @aral/content exec tsx scripts/generate-spaced-reviews.mjs
 */

const here = dirname(fileURLToPath(import.meta.url));
const unitDir = resolve(here, "..", "course", "en-tl", "units");

const reviewPasses = [
  { interval: "later the same day", focus: "Recognition" },
  { interval: "the next day", focus: "Guided recall" },
  { interval: "three days later", focus: "Active recall" },
  { interval: "one week later", focus: "Mixed retrieval" },
  { interval: "two weeks later", focus: "Production" },
  { interval: "one month later", focus: "Durable recall" },
  { interval: "six weeks later", focus: "Interleaved practice" },
  { interval: "three months later", focus: "Long-term retention" },
  { interval: "at the mastery checkpoint", focus: "Mastery check" },
];

function rotate(items, amount) {
  if (items.length < 2) return [...items];
  const offset = amount % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function reviewExercises(exercises, passIndex, lessonIndex) {
  let reordered = rotate(exercises, passIndex + lessonIndex + 1);
  if (passIndex % 2 === 1) reordered = reordered.reverse();

  return reordered.map((exercise) => {
    const copy = structuredClone(exercise);
    // Let the compiler derive an id from the unique review lesson id.
    delete copy.id;
    // Retrieval should become less scaffolded over successive reviews.
    if (passIndex >= 3) delete copy.hint;
    return copy;
  });
}

const sourceFiles = readdirSync(unitDir)
  .filter((name) => /^\d{3}-.*\.yaml$/.test(name) && !name.includes("-review-"))
  .sort();

if (sourceFiles.length === 0) throw new Error(`No authored unit files found in ${unitDir}`);

let sourceLessons = 0;
let sourceExercises = 0;
let generatedUnits = 0;
let generatedLessons = 0;
let generatedExercises = 0;
const skippedSources = [];

for (const sourceFile of sourceFiles) {
  let rawSource;
  try {
    rawSource = parse(readFileSync(join(unitDir, sourceFile), "utf8"));
  } catch (error) {
    skippedSources.push(sourceFile);
    console.warn(`Skipping invalid in-progress source ${sourceFile}: ${error.message.split(/\r?\n/, 1)[0]}`);
    continue;
  }

  const parsedSource = unitSchema.safeParse(rawSource);
  if (!parsedSource.success) {
    const firstIssue = parsedSource.error.issues[0];
    skippedSources.push(sourceFile);
    console.warn(
      `Skipping schema-invalid in-progress source ${sourceFile}: ` +
        `${firstIssue.path.join(".")}: ${firstIssue.message}`,
    );
    continue;
  }
  const source = parsedSource.data;

  sourceLessons += source.lessons.length;
  sourceExercises += source.lessons.reduce((total, lesson) => total + lesson.exercises.length, 0);

  for (const [passIndex, pass] of reviewPasses.entries()) {
    const passNumber = passIndex + 1;
    const paddedPass = String(passNumber).padStart(2, "0");
    const sourceStem = sourceFile.replace(/\.yaml$/, "");
    const outputFile = `review-${paddedPass}-${sourceStem}.yaml`;
    const outputPath = join(unitDir, outputFile);

    let existingContent;
    if (existsSync(outputPath)) {
      existingContent = readFileSync(outputPath, "utf8");
      const existingHeader = existingContent.split(/\r?\n/, 1)[0];
      if (existingHeader !== `# Generated from ${sourceFile}. Review pass ${passNumber} of ${reviewPasses.length}.`) {
        throw new Error(`Refusing to overwrite non-generated review file: ${outputFile}`);
      }
    }

    let lessons = source.lessons.map((lesson, lessonIndex) => ({
      ...structuredClone(lesson),
      id: `${lesson.id}-review-${paddedPass}`,
      title: `${lesson.title} - ${pass.focus}`,
      exercises: reviewExercises(lesson.exercises, passIndex, lessonIndex),
    }));

    // Late passes begin from a different lesson, interleaving old material
    // instead of preserving one memorized sequence.
    lessons = rotate(lessons, passIndex);
    if (passIndex >= 6 && passIndex % 2 === 0) lessons.reverse();

    const reviewUnit = {
      id: `${source.id}-review-${paddedPass}`,
      title: `${source.title} - Review ${passNumber}`,
      ...(source.section ? { section: source.section } : {}),
      description: `Review ${source.title.toLowerCase()}. Recommended interval: ${pass.interval}.`,
      tip:
        `Answer from memory before using choices or hints. This ${pass.focus.toLowerCase()} pass ` +
        "changes the exercise order between reviews.",
      lessons,
    };

    const header =
      `# Generated from ${sourceFile}. Review pass ${passNumber} of ${reviewPasses.length}.\n` +
      "# Regenerate with packages/content/scripts/generate-spaced-reviews.mjs.\n";
    const nextContent = header + stringify(reviewUnit, { lineWidth: 110 });
    if (existingContent !== nextContent) writeFileSync(outputPath, nextContent, "utf8");

    generatedUnits += 1;
    generatedLessons += lessons.length;
    generatedExercises += lessons.reduce((total, lesson) => total + lesson.exercises.length, 0);
  }
}

console.log(
  `Generated ${generatedUnits} review units: ` +
    `${generatedLessons} lessons and ${generatedExercises} exercises.`,
);
console.log(
  `Course exposure multiplier: ${(1 + generatedExercises / sourceExercises).toFixed(1)}x ` +
    `(${sourceLessons + generatedLessons} lessons, ${sourceExercises + generatedExercises} exercises total).`,
);
if (skippedSources.length > 0) {
  console.warn(`Skipped ${skippedSources.length} in-progress source file(s): ${skippedSources.join(", ")}`);
  process.exitCode = 2;
}
