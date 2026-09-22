// The drill wire contract — the question model, the drill shapes, and the
// type catalogue that /api/drills/* puts on the wire.
//
// This lives in src/lib (not src/data) because it is shared truth: one copy
// of twenty shapes instead of hand-mirrored declarations that drift. Keep this
// module pure — no imports, no React, no I/O.
//
// The old declaration sites re-export from here, so existing imports of
// `@/data/cambridge/types`, `@/data/drills/types`, `@/data/drills/constants`
// and `@/data/drills/queries` keep working unchanged.

/* ── The question model (Cambridge extraction schema) ─────────────────── */

export type QuestionType =
  | "true_false_not_given"
  | "yes_no_not_given"
  | "matching_headings"
  | "matching_information"
  | "matching_features"
  | "matching_sentence_endings"
  | "multiple_choice"
  | "multiple_choice_multi"
  | "sentence_completion"
  | "summary_completion"
  | "note_completion"
  | "form_completion"
  | "table_completion"
  | "flow_chart_completion"
  | "diagram_labeling"
  | "short_answer"
  | "map_labeling";

export interface Choice {
  label: string; // "A", "B", "i", "ii"...
  text: string;
}

export interface QuestionItem {
  number: number;          // 1..40 (0 for example items)
  prompt: string;          // The stem / statement / sentence-with-blank
  options?: Choice[];      // For multiple_choice / multiple_choice_multi
  example?: boolean;       // True when this item is the worked example, not scored
  exampleAnswer?: string;  // The pre-filled answer label for the example (e.g. "C")
  // Verbatim passage excerpt(s) the answer turns on. Used by the drill renderer
  // to highlight relevant text when the user checks an answer.
  // Use a string for single-answer types (MC, TFNG, YNGN, matching).
  // Use string[] for multiple_choice_multi — one entry per correct answer.
  //
  // On a NOT GIVEN item this is the *near miss*: the line the statement comes
  // closest to, which still never states it. The renderer labels it differently
  // ("the closest the passage comes"), because highlighting it as proof would
  // teach the opposite of the answer. It is optional there and always was, but
  // omitting it is no longer silence — the runner explains why nothing lit up.
  evidence?: string | string[];
}

/**
 * Optional per-group presentation overrides (edited in get9admin).
 * Keeps the shared book/category layout profile unless explicitly set.
 */
export interface QuestionGroupLayout {
  /**
   * When true, CD notes render the context string as authored — skip
   * `normalizeFlattenedNoteContext` (which turns "Label: long phrase 1_____"
   * into a section header + bullet), preserve authored dash markers, and avoid
   * inventing emphasis for colon-prefixed bullet text. Use for handouts that
   * already match the paper (e.g. Cambridge 18 Test 1 Transport survey).
   */
  asAuthored?: boolean;
  /** Force-center the main notes/form title (group.title or first context line). */
  centerTitle?: boolean;
  /** Override the book family's notes layout mode for this group only. */
  notesMode?: "official" | "markup" | "plain";
  /**
   * Show `•` / `–` markers on note/form bullet rows. Default true (omit or true).
   * Set false for paper handouts without dots — indent and blank alignment stay
   * the same; markers are only hidden, not stripped from the context string.
   */
  showBullets?: boolean;
}

export interface QuestionGroup {
  range: [number, number]; // e.g. [1, 5] for Q1-5
  type: QuestionType;
  instructions: string;    // Verbatim instruction line from the book
  /**
   * Optional paper-style title *inside* the notes/summary/table border
   * (e.g. Cambridge 15 T1 Q1–4: "The nutmeg tree and fruit").
   * Not the same as `context` section headers inside the skeleton.
   */
  title?: string;
  /** Heading inside the listening matching options box. */
  optionsTitle?: string;
  /** Heading above the listening matching question rows. */
  itemsTitle?: string;
  context?: string;        // Shared content: summary text, table, flow chart skeleton
  wordLimit?: string;      // "NO MORE THAN TWO WORDS", "ONE WORD ONLY"
  choices?: Choice[];      // The pool for matching tasks (headings, features, endings)
  items: QuestionItem[];   // One per number in range
  imageUrl?: string;       // Diagram/map image for diagram_labeling / map_labeling groups
  /** Per-group layout overrides from the admin editor. */
  layout?: QuestionGroupLayout;
}

export interface Paragraph {
  label?: string; // "A", "B" — only when the book labels paragraphs
  text: string;
  /** Blank spacer row — renders as vertical gap between paragraphs (no body text). */
  spacer?: boolean;
}

export interface ReadingPassage {
  number: 1 | 2 | 3;
  title: string;
  subtitle?: string;
  paragraphs: Paragraph[];
  questionRange: [number, number]; // usually [1,13], [14,26], [27,40]
  groups: QuestionGroup[];
}

/* ── Answers ────────────────────────────────────────────────────────────── */

/** What a reader types or picks for one question number. */
export type AnswerValue = string | string[];

/* ── Drills ─────────────────────────────────────────────────────────────── */

// Exactly the three levels stored for Daily drills.
// Stored as the literal lowercase string on the drill document.
export type DrillDifficulty = "easy" | "medium" | "hard";

export const DRILL_DIFFICULTIES: ReadonlyArray<{
  id: DrillDifficulty;
  label: string;
}> = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

export function isDrillDifficulty(v: unknown): v is DrillDifficulty {
  return v === "easy" || v === "medium" || v === "hard";
}

export type DrillSkill = "reading" | "listening";

/** Listening drill context — the audio (+ transcript/map) in place of a passage. */
export interface ListeningContext {
  /**
   * Raw asset path or absolute URL — and `null` for the part of the TTS pool
   * whose recording has not been generated yet (271 of 430 episodes as of
   * 2026-08). Players must branch on it; feeding a null to an audio element
   * is an eternal spinner. `resolveCambridgeAsset` accepts the null.
   */
  audioUrl: string | null;
  /** Full transcript (revealed after submit for review). */
  transcript?: string;
  /** Scenario line, e.g. "Conversation between a student and a librarian". */
  context?: string;
  /** Raw "-map.png" path, only for map/diagram labelling groups. */
  mapImageUrl?: string;
  /**
   * AI image-generation prompt for map/diagram art (authored with the script).
   * Shown to admins so they can copy-paste into an image model and attach the result.
   */
  imagePrompt?: string;
}

// One drill = one passage + ONE question group from that passage (filtered to a
// single question type) + the answer key entries for that group's range.
//
// Tier 1: drills are sliced on the fly from `cambridge_tests` rows. They are
// NOT persisted — the `id` here is a stable identifier derived from source
// coordinates (book / test / passage / type), not a Postgres UUID. Tier 3
// (Daily, AI-generated) drills come from the `drills` collection and carry an
// actual UUID + difficulty tag.
//
// On the wire (GET /api/drills/item) `answers` is always `{}` and
// `listening.transcript` is absent — `forClientDrill` strips both; they come
// back from POST /api/drills/submit.
export interface Drill {
  /** Stable identifier — for tier-1 slices, derived from source coords. */
  id: string;
  /**
   * Short card title shown in the drill list (must be unique/distinct per drill).
   * Prefer topic nouns — not “A university lecture on…”.
   */
  title?: string;
  /** Which skill the drill exercises. Reading uses `passage`; listening uses `listening`. */
  skill: DrillSkill;
  questionType: QuestionType;
  /** Where it came from: "cambridge-18/test-1/passage-2/matching_headings". */
  source: string;
  /** Only set for Daily drills (tier 3). Tier-1 Cambridge slices are untagged. */
  difficulty?: DrillDifficulty;
  /** Present for reading drills. */
  passage?: ReadingPassage;
  /** Present for listening drills. */
  listening?: ListeningContext;
  group: QuestionGroup;
  /** Answer key sliced to this group's range only. */
  answers: Record<number, AnswerValue>;
  /**
   * Authoring revision. Absent / 1 = written before the Cambridge 14-19 study;
   * 2 = written under the current speech-realism rules (answers spoken once,
   * natural contractions, real distractors). Drill rows surface higher
   * revisions first so students meet the best material we have.
   */
  rev?: number;
}

/* ── List pages (GET /api/drills/list) ──────────────────────────────────── */

/** A row in a drill list: enough to render a card, not enough to sit an exam. */
export type DrillListCard = {
  id: string;
  source: string;
  difficulty?: DrillDifficulty;
  title: string;
  skill: DrillSkill;
  questionType: QuestionType;
};

export type DrillListPage = {
  cards: DrillListCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasDifficulty: boolean;
  /** First N free drill ids for this type (stable across pages). */
  freeIds: string[];
};

/* ── Submitting (POST /api/drills/submit) ───────────────────────────────── */

/**
 * The scored reply — the only moment the answer key (and, for listening, the
 * transcript) leaves the server.
 */
export type DrillSubmitResult = {
  ok: true;
  drillId: string;
  correct: number;
  total: number;
  /** The key, keyed by question number as a string (JSON object keys). */
  correctAnswers: Record<string, AnswerValue>;
  /** Listening only, revealed for review. */
  transcript?: string;
  /**
   * Listening only: when each answer is said, so review can replay the seconds
   * that carried it. Absent until `scripts/tts/align-answers.ts` has run for
   * that episode — the marked transcript works without it.
   */
  answerTimings?: Record<string, { at: number; from: number; to: number }>;
  /**
   * The passage/transcript excerpt each answer turns on, keyed by question
   * number. Travels with the key and for the same reason: an excerpt that
   * proves the answer *is* the answer for a type like `matching_information`
   * ("which paragraph mentions X") — one Ctrl-F away — so shipping it on the
   * drill payload handed the key to anyone reading the network tab.
   */
  evidence?: Record<string, string | string[]>;
};

/**
 * The authored evidence in a set of groups, keyed by question number.
 *
 * Server-side companion to the `evidence` strip in `lib/drill-client.ts` and
 * `lib/exam-client.ts`: those two take it off the payload, this puts it back
 * in the scored reply, so review is unchanged and nothing is revealed early.
 */
export function collectEvidence(
  groups: Array<{ items?: QuestionItem[] } | undefined>,
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const group of groups) {
    for (const item of group?.items ?? []) {
      if (item.evidence !== undefined) out[String(item.number)] = item.evidence;
    }
  }
  return out;
}

/* ── The type catalogue ─────────────────────────────────────────────────── */

// The reading-applicable question types we slice into drills for tier 1.
// `map_labeling` is listening-only and intentionally excluded.
//
// The list route matches on `slug` and answers an unknown one with a 400, so
// a client holding a stale copy of this list fails loudly, not silently.
export const DRILL_TYPES: ReadonlyArray<{
  type: QuestionType;
  label: string;
  slug: string;
}> = [
  { type: "true_false_not_given", label: "True / False / Not Given", slug: "true-false-not-given" },
  { type: "yes_no_not_given", label: "Yes / No / Not Given", slug: "yes-no-not-given" },
  { type: "matching_headings", label: "Matching Headings", slug: "matching-headings" },
  { type: "matching_information", label: "Matching Information", slug: "matching-information" },
  { type: "matching_features", label: "Matching Features", slug: "matching-features" },
  {
    type: "matching_sentence_endings",
    label: "Matching Sentence Endings",
    slug: "matching-sentence-endings",
  },
  { type: "multiple_choice", label: "Multiple Choice", slug: "multiple-choice" },
  {
    type: "multiple_choice_multi",
    label: "Multiple Choice (Multi-Answer)",
    slug: "multiple-choice-multi",
  },
  { type: "sentence_completion", label: "Sentence Completion", slug: "sentence-completion" },
  { type: "summary_completion", label: "Summary Completion", slug: "summary-completion" },
  { type: "note_completion", label: "Note Completion", slug: "note-completion" },
  { type: "table_completion", label: "Table Completion", slug: "table-completion" },
  { type: "flow_chart_completion", label: "Flow-Chart Completion", slug: "flow-chart-completion" },
  { type: "diagram_labeling", label: "Diagram Labeling", slug: "diagram-labeling" },
  { type: "short_answer", label: "Short-Answer Questions", slug: "short-answer" },
];

// Listening-applicable question types, sliced from Cambridge listening sections.
// Counts hide any type with no source material, so this list can be generous.
export const LISTENING_DRILL_TYPES: ReadonlyArray<{
  type: QuestionType;
  label: string;
  slug: string;
}> = [
  { type: "note_completion", label: "Form / Note Completion", slug: "note-completion" },
  { type: "table_completion", label: "Table Completion", slug: "table-completion" },
  { type: "flow_chart_completion", label: "Flow-Chart Completion", slug: "flow-chart-completion" },
  { type: "sentence_completion", label: "Sentence Completion", slug: "sentence-completion" },
  { type: "summary_completion", label: "Summary Completion", slug: "summary-completion" },
  { type: "multiple_choice", label: "Multiple Choice", slug: "multiple-choice" },
  { type: "multiple_choice_multi", label: "Multiple Choice (Multi-Answer)", slug: "multiple-choice-multi" },
  { type: "matching_information", label: "Matching", slug: "matching-information" },
  { type: "matching_features", label: "Matching Features", slug: "matching-features" },
  { type: "map_labeling", label: "Map / Plan Labelling", slug: "map-labeling" },
  { type: "diagram_labeling", label: "Diagram Labelling", slug: "diagram-labeling" },
  { type: "short_answer", label: "Short-Answer Questions", slug: "short-answer" },
];
