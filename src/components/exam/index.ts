export {
  ExamChrome,
  ExamPartBanner,
  ExamPauseOverlay,
  EXAM_SHELL,
  type ExamChromeProps,
} from "./ExamChrome";

export {
  ExamResultsDialog,
  type ExamResultsDialogProps,
} from "./ExamResultsDialog";

/** Computer-delivered IELTS shell — the test-day screen. */
export {
  CdExamShell,
  CdExamNav,
  CdMenuSegment,
  CdPartBanner,
  CdScrollArea,
  CdPauseOverlay,
  CdScoringVeil,
  CdStartGate,
  CdSubmitConfirm,
  ExamNotesPad,
  CD_SHELL,
  CD_FONT,
  bookLabelFrom,
  candidateIdFrom,
  focusQuestion,
  formatExamTime,
  formatRemaining,
  hasAnswer,
  type CdExamShellProps,
  type CdExamNavProps,
  type CdFontFamily,
  type CdFontScale,
  type CdNotice,
  type CdPart,
} from "./CdExamShell";

/** Crash recovery for a paper in progress. */
export {
  useExamDraft,
  useUnloadGuard,
  describeSavedAt,
  type ExamDraft,
  type ExamDraftMeta,
} from "./exam-draft";

/** Server-scored submission shared by the Reading and Listening papers. */
export {
  useExamSubmission,
  type ExamSubmission,
  type ExamModule,
} from "./use-exam-submission";
