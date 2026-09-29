import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "yaml";
import { unitSchema } from "../src/schema";

const unitDir = resolve(import.meta.dirname, "..", "course", "en-tl", "units");
const allFiles = readdirSync(unitDir);
const sourceFiles = allFiles.filter((file) => /^\d{3}-.*\.yaml$/.test(file)).sort();
const expectedFiles = new Set(
  sourceFiles.flatMap((sourceFile) =>
    Array.from({ length: 9 }, (_, index) =>
      `review-${String(index + 1).padStart(2, "0")}-${sourceFile}`,
    ),
  ),
);
const files = allFiles.filter((file) => file.startsWith("review-") && file.endsWith(".yaml")).sort();
const actualFiles = new Set(files);
const missingFiles = [...expectedFiles].filter((file) => !actualFiles.has(file));
const unexpectedFiles = files.filter((file) => !expectedFiles.has(file));
if (missingFiles.length > 0 || unexpectedFiles.length > 0) {
  throw new Error(
    [
      missingFiles.length > 0 ? `Missing reviews: ${missingFiles.join(", ")}` : "",
      unexpectedFiles.length > 0 ? `Unexpected reviews: ${unexpectedFiles.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

const unitIds = new Set<string>();
const lessonIds = new Set<string>();
const exerciseIds = new Set<string>();
let exerciseCount = 0;
const invalidFiles: string[] = [];

for (const file of files) {
  const parsed = unitSchema.safeParse(parse(readFileSync(join(unitDir, file), "utf8")));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    invalidFiles.push(`${file}: ${issue.path.join(".")}: ${issue.message}`);
    continue;
  }
  const unit = parsed.data;
  if (unitIds.has(unit.id)) throw new Error(`Duplicate review unit id: ${unit.id}`);
  unitIds.add(unit.id);

  for (const lesson of unit.lessons) {
    if (lessonIds.has(lesson.id)) throw new Error(`Duplicate review lesson id: ${lesson.id}`);
    lessonIds.add(lesson.id);
    for (const [index, exercise] of lesson.exercises.entries()) {
      const exerciseId = exercise.id ?? `${lesson.id}-ex${index + 1}`;
      if (exerciseIds.has(exerciseId)) throw new Error(`Duplicate review exercise id: ${exerciseId}`);
      exerciseIds.add(exerciseId);
      exerciseCount += 1;
    }
  }
}

if (invalidFiles.length > 0) {
  throw new Error(`Invalid generated review files:\n${invalidFiles.join("\n")}`);
}

console.log(
  `Validated ${files.length} review units, ${lessonIds.size} lessons, and ${exerciseCount} exercises; ` +
    "the review set is complete and all ids are unique.",
);
