/**
 * Cambridge IELTS JSON schema contract for Get9.
 * Keep in sync with src/data/cambridge/types.ts.
 */

export const VALID_QUESTION_TYPES = new Set([
  "true_false_not_given",
  "yes_no_not_given",
  "matching_headings",
  "matching_information",
  "matching_features",
  "matching_sentence_endings",
  "multiple_choice",
  "multiple_choice_multi",
  "sentence_completion",
  "summary_completion",
  "note_completion",
  "form_completion",
  "table_completion",
  "flow_chart_completion",
  "diagram_labeling",
  "short_answer",
  "map_labeling",
]);

/** OCR / legacy aliases → canonical type. */
export const TYPE_ALIASES = {
  matching: "matching_features",
  classification: "matching_features",
  classify: "matching_features",
  summary_completion_word_bank: "summary_completion",
  form: "form_completion",
  tfng: "true_false_not_given",
  ynng: "yes_no_not_given",
  true_false: "true_false_not_given",
  yes_no: "yes_no_not_given",
  mcq: "multiple_choice",
  multiple_choice_single: "multiple_choice",
  multi_choice: "multiple_choice_multi",
  sentence_ending: "matching_sentence_endings",
  sentence_endings: "matching_sentence_endings",
  matching_sentence_ending: "matching_sentence_endings",
  matching_feature: "matching_features",
  matching_info: "matching_information",
  matching_heading: "matching_headings",
  matching_headings_list: "matching_headings",
  note: "note_completion",
  summary: "summary_completion",
  table: "table_completion",
  flowchart: "flow_chart_completion",
  flow_chart: "flow_chart_completion",
  diagram: "diagram_labeling",
  map: "map_labeling",
  plan: "map_labeling",
  plan_labeling: "map_labeling", // IELTS "plan" = building floor plan → map_labeling UI
  short: "short_answer",
};

export const COMPLETION_TYPES = new Set([
  "summary_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
]);

export const MATCHING_TYPES = new Set([
  "matching_headings",
  "matching_information",
  "matching_features",
  "matching_sentence_endings",
]);

export const MCQ_TYPES = new Set(["multiple_choice", "multiple_choice_multi"]);

/** Types that need a shared letter/heading bank on `group.choices`. */
export const CHOICES_POOL_TYPES = new Set([
  "matching_headings",
  "matching_features",
  "matching_sentence_endings",
]);

export function canonicalizeType(type) {
  if (type == null || type === "") return null;
  const key = String(type).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (VALID_QUESTION_TYPES.has(key)) return key;
  if (TYPE_ALIASES[key]) return TYPE_ALIASES[key];
  return key; // unknown — validator will flag
}

export function booksRoot(cwd = process.cwd()) {
  return `${cwd}/src/data/cambridge/books`;
}

export function publicRoot(cwd = process.cwd()) {
  return `${cwd}/public/cambridge`;
}
