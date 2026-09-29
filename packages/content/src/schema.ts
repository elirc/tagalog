import { z } from "zod";

const nonEmptyString = z.string().trim().min(1);
const hexColor = nonEmptyString.regex(/^#[0-9a-f]{6}$/i, "expected a six-digit hex color");

/**
 * Authoring schema for YAML course files. This is deliberately looser and
 * friendlier than the compiled CourseBundle types in @aral/core — the
 * compiler (compile.ts) transforms authoring shapes into runtime shapes.
 */

export const gradingFlagsSchema = z
  .object({
    ng_nang: z.boolean().optional(),
    hyphens: z.boolean().optional(),
  })
  .strict();

const base = {
  id: nonEmptyString.optional(), // auto-assigned "<lessonId>-ex<N>" when omitted
  audio: nonEmptyString.optional(),
  /**
   * What the clip says, in the target language. Only needed where the compiler
   * can't infer it — notably `choice`, whose answer may be in either language.
   * Feeds the TTS fallback and scripts/generate-audio (AUD-02).
   */
  audio_text: nonEmptyString.optional(),
  hint: nonEmptyString.optional(),
};

export const choiceSchema = z
  .object({
    ...base,
    type: z.literal("choice"),
    prompt: nonEmptyString,
    answer: nonEmptyString,
    distractors: z.array(nonEmptyString).length(3),
  })
  .strict();

/**
 * translate: direction is inferred from which fields are present —
 * prompt_tl/answer_en (understand Tagalog) or prompt_en/answer_tl (produce it).
 * word_bank defaults to the answer's words plus extra_words, shuffled
 * deterministically.
 */
export const translateSchema = z
  .object({
    ...base,
    type: z.literal("translate"),
    prompt_tl: nonEmptyString.optional(),
    answer_en: nonEmptyString.optional(),
    prompt_en: nonEmptyString.optional(),
    answer_tl: nonEmptyString.optional(),
    accept: z.array(nonEmptyString).optional(),
    word_bank: z.array(nonEmptyString).optional(),
    extra_words: z.array(nonEmptyString).optional(),
    grading: gradingFlagsSchema.optional(),
  })
  .strict();

/** zod discriminatedUnion can't hold refined members, so this runs in the compiler */
export function assertTranslateDirection(e: z.infer<typeof translateSchema>, where: string) {
  const toBase = Boolean(e.prompt_tl && e.answer_en && !e.prompt_en && !e.answer_tl);
  const toTarget = Boolean(e.prompt_en && e.answer_tl && !e.prompt_tl && !e.answer_en);
  if (!toBase && !toTarget)
    throw new Error(`${where}: translate needs exactly one of prompt_tl+answer_en or prompt_en+answer_tl`);
}

export const listenSchema = z
  .object({
    ...base,
    type: z.literal("listen"),
    audio: nonEmptyString, // required: this is an audio exercise
    answer_tl: nonEmptyString,
    accept: z.array(nonEmptyString).optional(),
    word_bank: z.array(nonEmptyString).optional(),
    extra_words: z.array(nonEmptyString).optional(),
    grading: gradingFlagsSchema.optional(),
  })
  .strict();

export const matchSchema = z
  .object({
    ...base,
    type: z.literal("match"),
    pairs: z.array(z.object({ tl: nonEmptyString, en: nonEmptyString }).strict()).min(2),
  })
  .strict();

export const fillBlankSchema = z
  .object({
    ...base,
    type: z.literal("fill_blank"),
    sentence: nonEmptyString.refine((s) => s.includes("___"), { message: "sentence must contain ___" }),
    translation: nonEmptyString.optional(),
    answer: nonEmptyString,
    options: z.array(nonEmptyString).optional(),
    accept: z.array(nonEmptyString).optional(),
    grading: gradingFlagsSchema.optional(),
  })
  .strict();

export const exerciseSchema = z.discriminatedUnion("type", [
  choiceSchema,
  translateSchema,
  listenSchema,
  matchSchema,
  fillBlankSchema,
]);

export const lessonSchema = z
  .object({
    id: nonEmptyString,
    title: nonEmptyString,
    // ≤95: /sync caps per-event xp at 100 and a perfect run adds +5 (core
    // PERFECT_BONUS_XP) — a bigger authored value would produce events the
    // server rejects
    xp: z.number().int().positive().max(95).default(10),
    exercises: z.array(exerciseSchema).min(1),
  })
  .strict();

export const unitSchema = z
  .object({
    id: nonEmptyString,
    title: nonEmptyString,
    /** id of a section declared in course.yaml; unknown ids fail the build */
    section: nonEmptyString.optional(),
    description: nonEmptyString.optional(),
    tip: nonEmptyString.optional(),
    lessons: z.array(lessonSchema).min(1),
  })
  .strict();

export const sectionSchema = z
  .object({
    id: nonEmptyString,
    title: nonEmptyString,
    subtitle: nonEmptyString.optional(),
    color: hexColor.optional(),
  })
  .strict();

export const courseMetaSchema = z
  .object({
    id: nonEmptyString, // "en-tl"
    base_lang: nonEmptyString,
    target_lang: nonEmptyString,
    version: z.number().int().positive(),
    title: nonEmptyString,
    /** ordered bands the course map groups units into */
    sections: z.array(sectionSchema).optional(),
  })
  .strict();

export const vocabFileSchema = z.array(
  z
    .object({
      id: nonEmptyString,
      lemma: nonEmptyString,
      translation: nonEmptyString,
      audio: nonEmptyString.optional(),
      notes: nonEmptyString.optional(),
    })
    .strict(),
);

export type AuthoredExercise = z.infer<typeof exerciseSchema>;
export type AuthoredUnit = z.infer<typeof unitSchema>;
export type CourseMeta = z.infer<typeof courseMetaSchema>;
