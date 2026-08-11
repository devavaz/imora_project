import type { QuestionType } from "@/data/cambridge/types";

/**
 * Map OCR/legacy type strings to the canonical renderer type.
 * Keep in sync with scripts/cambridge/lib/schema.mjs TYPE_ALIASES.
 */
export function resolveRenderType(type: string): QuestionType | string {
  const key = String(type ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const aliases: Record<string, QuestionType> = {
    matching: "matching_features",
    classification: "matching_features",
    classify: "matching_features",
    matching_feature: "matching_features",
    sentence_endings: "matching_sentence_endings",
    sentence_ending: "matching_sentence_endings",
    matching_sentence_ending: "matching_sentence_endings",
    matching_heading: "matching_headings",
    matching_info: "matching_information",
    mcq: "multiple_choice",
    multi_choice: "multiple_choice_multi",
    form: "form_completion",
    note: "note_completion",
    summary: "summary_completion",
    table: "table_completion",
    flowchart: "flow_chart_completion",
    flow_chart: "flow_chart_completion",
    diagram: "diagram_labeling",
    map: "map_labeling",
    plan: "map_labeling",
    plan_labeling: "map_labeling",
    short: "short_answer",
    tfng: "true_false_not_given",
    ynng: "yes_no_not_given",
    true_false: "true_false_not_given",
    yes_no: "yes_no_not_given",
  };
  return aliases[key] ?? type;
}
