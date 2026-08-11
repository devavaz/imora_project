/**
 * Public barrel for the IELTS question renderer.
 *
 * The renderer used to live entirely in this file (~4.8k lines). It is now
 * split into focused modules (question-type, blank-resolve, blank-inputs,
 * question-shell, flow-chart-parse, flow-chart-block, context-block,
 * matching-grid, choices-bank, map-labeling-block, question-renderer, and the
 * per-type views under `views/`) so `QuestionRenderer` can lazy-load each
 * question type's UI via `next/dynamic` instead of shipping all of them on
 * every exam/drill page.
 *
 * This file only re-exports the same public API existing call sites already
 * depend on — nothing here should statically pull in `QuestionRenderer`'s
 * view chunks; `question-renderer.tsx` itself uses `next/dynamic` for those.
 *
 * IMPORTANT: leaf modules under this directory must never import from this
 * barrel (it would reintroduce the cycle this split removes) — they import
 * their peers directly.
 */

export { resolveRenderType } from "./question-type";
export { renderInstructions } from "./instructions";
export {
  contextCoveredNumbers,
  hasAnswerBlank,
  makePlaceholderRe,
  resolveBlankNumbers,
} from "./blank-resolve";
export {
  extractStem,
  isAnswerCorrect,
  renderContextWithBlanks,
  scoreGroup,
  TextInput,
  type AnswerValue,
} from "./blank-inputs";
export { parseFlowChartSteps, splitMainKey } from "./flow-chart-parse";
export { ContextBlock } from "./context-block";
export { QuestionRenderer } from "./question-renderer";
