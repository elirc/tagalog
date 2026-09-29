/**
 * Content types shared by the compiler, API, and both clients.
 * A CourseBundle is the compiled, immutable artifact clients download.
 */

/** BCP 47 language tag, such as "en", "tl", or "es". */
export type LangCode = string;

export interface CourseBundle {
  /** e.g. "en-tl" (base-target) — the CON-04 extensibility key */
  id: string;
  baseLang: LangCode;
  targetLang: LangCode;
  version: number;
  title: string;
  units: Unit[];
  /** ordered curriculum sections that group units on the course map */
  sections?: Section[];
  /** vocabId -> entry; exercises reference these for audio/translations */
  vocab: Record<string, VocabEntry>;
  /** audioRef -> relative file path within the bundle (e.g. "audio/kumusta_ka.mp3") */
  audio: Record<string, string>;
  /**
   * audioRef -> target-language text spoken in that clip (null when unknown).
   * Lets clients fall back to device TTS while a recording is missing (AUD-02).
   */
  audioTexts?: Record<string, string | null>;
}

/** A named group of units. Units refer to a section by id. */
export interface Section {
  id: string;
  title: string;
  subtitle?: string;
  /** hex accent used by the clients for this band */
  color?: string;
}

export interface VocabEntry {
  id: string;
  lemma: string; // target-language word/phrase
  translation: string; // base-language meaning
  audio?: string; // audioRef
  notes?: string;
}

export interface Unit {
  id: string;
  title: string;
  /** id of the Section this unit belongs to (undefined = ungrouped) */
  section?: string;
  description?: string;
  /** short grammar/culture note shown on the course map */
  tip?: string;
  lessons: Lesson[];
}

export interface Lesson {
  id: string;
  title: string;
  xp: number;
  exercises: Exercise[];
}

export interface ExerciseBase {
  id: string;
  /** audioRef played with the prompt (target-language audio) */
  audio?: string;
  hint?: string;
}

/** Pick the right answer among distractors. */
export interface ChoiceExercise extends ExerciseBase {
  type: "choice";
  prompt: string;
  answer: string;
  distractors: string[];
}

/** Translate a sentence by tapping words from a bank. */
export interface TranslateTapsExercise extends ExerciseBase {
  type: "translate_taps";
  /** which way we translate; prompt is shown, answer is built from the bank */
  direction: "target_to_base" | "base_to_target";
  prompt: string;
  answer: string;
  /** additional accepted answers */
  accept?: string[];
  wordBank: string[];
  grading?: GradingFlags;
}

/** "Tap what you hear" — audio prompt, build the target-language sentence. */
export interface ListenExercise extends ExerciseBase {
  type: "listen";
  audio: string; // required for this type
  answer: string;
  accept?: string[];
  wordBank: string[];
  grading?: GradingFlags;
}

/** Match target-language words to base-language translations. */
export interface MatchPairsExercise extends ExerciseBase {
  type: "match_pairs";
  pairs: Array<{ left: string; right: string }>;
}

/** Sentence with a blank; pick or type the missing word. */
export interface FillBlankExercise extends ExerciseBase {
  type: "fill_blank";
  /** sentence containing "___" where the answer goes */
  sentence: string;
  translation?: string;
  answer: string;
  /** if present, render as buttons; otherwise free text input */
  options?: string[];
  accept?: string[];
  grading?: GradingFlags;
}

export interface GradingFlags {
  /** accept ng/nang interchangeably (CNT-04) */
  ngNang?: boolean;
  /** tolerate missing hyphens in reduplication: "araw-araw" vs "araw araw" */
  hyphens?: boolean;
}

export type Exercise =
  | ChoiceExercise
  | TranslateTapsExercise
  | ListenExercise
  | MatchPairsExercise
  | FillBlankExercise;

export type ExerciseType = Exercise["type"];

/* ------------------------------------------------------------------ *
 * Split bundle (PERF-01)
 *
 * The full CourseBundle is ~60 MB once spaced-review units are generated,
 * so no client may load it whole. The compiler emits it as a tier of small
 * chunks, and each screen fetches only the tier it needs:
 *
 *   CourseIndex   (~1 KB)    section list — always loaded
 *   SectionChunk  (~90 KB)   the units of one section, without lessons
 *   UnitChunk     (~13 KB)   one unit's lessons, exercises and audio text
 *   LessonMap     (~60 KB)   lessonId -> unitId, sharded by first character
 *
 * Progress is a *prefix* of course order (a lesson only unlocks once every
 * earlier one is done), which is why a stub needs just its first and last
 * lesson id to answer "started?" and "finished?" without the lesson list.
 * ------------------------------------------------------------------ */

/** A lesson as it appears on the course map, without its exercises. */
export interface LessonStub {
  id: string;
  title: string;
  xp: number;
  /** how many exercises the lesson has (progress dots, time estimate) */
  exerciseCount: number;
}

/** A unit as it appears in a section listing, without its lessons. */
export interface UnitStub {
  id: string;
  title: string;
  lessonCount: number;
  /** total XP on offer, for the unit card */
  xp: number;
  /** completing this unlocks the unit (see the prefix note above) */
  firstLessonId: string;
  /** completing this completes the unit */
  lastLessonId: string;
}

/** A section as it appears in the index, without its units. */
export interface SectionStub extends Section {
  unitCount: number;
  lessonCount: number;
  firstLessonId: string;
  lastLessonId: string;
}

/** The always-loaded skeleton of a course: sections only, ~1 KB. */
export interface CourseIndex {
  id: string;
  baseLang: LangCode;
  targetLang: LangCode;
  version: number;
  title: string;
  sections: SectionStub[];
  unitCount: number;
  lessonCount: number;
}

/** The units of one section. Fetched when that section is on screen. */
export interface SectionChunk {
  id: string;
  units: UnitStub[];
}

/**
 * One unit with everything needed to play it: lessons, exercises, and the
 * TTS fallback text for exactly the audio refs it uses (so playing a clip
 * costs no extra request).
 */
export interface UnitChunk extends Unit {
  audioTexts: Record<string, string | null>;
}

/** lessonId -> unitId for one shard of the lesson-id space. */
export type LessonMapShard = Record<string, string>;
