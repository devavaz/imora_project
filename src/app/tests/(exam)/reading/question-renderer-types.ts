import type React from "react";
import type { QuestionGroup } from "@/data/cambridge/types";
import type { AnswerValue } from "@/lib/scoring";
import type { MatchingChrome } from "./matching-dnd";
import type { parseStyledTitle } from "@/lib/title-style";
import type { LayoutProfile } from "@/data/cambridge/layout-profiles";

export interface QuestionRendererProps {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  markedQuestions: Record<number, boolean>;
  onToggleMark: (qNum: number) => void;
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  /** Optional: URL to the map image used by `map_labeling` groups (listening). */
  mapImageUrl?: string;
  /** Admin-only: slot id for the map/diagram image so the admin overlay can replace it. */
  adminSlotId?: string;
  /** Drills: highlight passage evidence when the incorrect status icon is tapped. */
  onExplainRequest?: (qNum: number | null) => void;
  /** Paragraph labels from the current passage (e.g. ["A","B","C","D","E"]) used by matching_information. */
  paragraphLabels?: string[];
  /**
   * Book-family presentation (Cambridge official vs ZIM markup vs …).
   * Resolve with `resolveLayoutProfile(bookId)` so categories never share
   * heuristics accidentally.
   */
  layout?: LayoutProfile;
}

/** Per-question shell props factory shared by every type view (see `question-shell.tsx`). */
export type ShellPropsFn = (qNum: number) => {
  qNum: number;
  active: boolean;
  marked: boolean;
  onToggleMark: (qNum: number) => void;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  userAnswer: AnswerValue | undefined;
  wrong: boolean;
  explainOpen: boolean;
  onToggleExplain?: (qNum: number) => void;
};

/**
 * Props every lazily-loaded question-type view receives from `QuestionRenderer`.
 * Combines the public `QuestionRendererProps` with the values `QuestionRenderer`
 * already computes once per render (heading, title styling, per-question shell
 * builder, …) so views stay pure "given these, render this" components.
 */
export type TypeViewProps = QuestionRendererProps & {
  renderType: string;
  heading: React.ReactNode;
  groupTitle: string;
  groupTitleStyle: ReturnType<typeof parseStyledTitle>;
  forceCenterTitle: boolean;
  matchingChrome: MatchingChrome;
  openExplain: number | null;
  onToggleExplain?: (qNum: number) => void;
  shellProps: ShellPropsFn;
};
