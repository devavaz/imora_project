export { ExamChrome } from "./ExamChrome";

export { ExamResultsDialog } from "./ExamResultsDialog";

/** Computer-delivered IELTS shell — the test-day screen. */
export {
  CdExamShell,
  CdExamNav,
  CdMenuSegment,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  CdStartGate,
  CdSubmitConfirm,
  bookLabelFrom,
  candidateIdFrom,
  focusQuestion,
  hasAnswer,
  type CdFontFamily,
  type CdFontScale,
  type CdNotice
} from "./CdExamShell";

/** Crash recovery for a paper in progress. */
export {
  useExamDraft,
  useUnloadGuard,
  describeSavedAt,
} from "./exam-draft";

/** Server-scored submission shared by the Reading and Listening papers. */
export { useExamSubmission } from "./use-exam-submission";
