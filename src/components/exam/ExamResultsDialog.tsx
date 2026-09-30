"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ArrowLeft } from "@phosphor-icons/react";

import { getTypeCoaching } from "@/data/drills/type-coaching";
import {
  buildQuestions,
  countMarks,
  drillHref,
  questionTypeLabel,
  tallyTypes,
  weakestTally,
  type ReportRun,
  type ReportSkill,
  type ReportTypeSource,
} from "@/lib/exam-report";
import { paceVerdict } from "@/lib/drill-pace";
import { BandUnlocks } from "./BandUnlocks";
import { ShareResultButton } from "./ShareResultButton";
import {
  REPORT_ACTION,
  REPORT_ACTION_GHOST,
  ReportAnswerSheet,
  ReportBandBox,
  ReportBlock,
  ReportDesk,
  ReportNextStep,
  ReportNote,
  ReportSheet,
  ReportTallyTable,
} from "./ScoreReport";

/**
 * "58 min", "1h 09m" — the metadata block's time, not a countdown.
 *
 * Not `formatExamTime`: it renders mm:ss, so an hour-long paper prints
 * "68:40" on a line of dotted-leader form fields, where it reads as a clock
 * face rather than as a duration.
 */
function formatSpent(seconds: number): string {
  const mins = Math.round(Math.max(0, seconds) / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

type ExamResultsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Which paper this was — decides the type catalogue and the pace line. */
  skill: ReportSkill;
  /** "Test Report Form" is the title; this is the line above it. */
  masthead: string;
  /** "Reading" / "Listening · Section 3" — printed in the metadata block. */
  moduleLabel: string;
  /** "Cambridge 19 · Test 3" */
  testLabel: string;
  /** The exam shell's own candidate number, so the form matches the paper. */
  candidateId: string;
  /** Shown under an empty band box on a restricted sitting. */
  noBandNote?: string;
  score: number | null;
  /** Denominator for the raw score (usually 40 or the passage/section range). */
  total: number;
  /** When set, stamp the band; when null, the box prints an em dash. */
  band: number | null;
  timeUsedSeconds: number;
  markedCount: number;
  /** Inclusive question range for the answer sheet. */
  questionStart: number;
  questionCount: number;
  /** Passages or sections in range — the answer sheet breaks on these. */
  runs: readonly ReportRun[];
  /** Question groups in range, for the by-type breakdown. */
  groups: readonly ReportTypeSource[];
  /** Return true when the answer for that question number is correct. */
  isCorrect: (qNum: number) => boolean;
  /** Return true when the student entered something for that question. */
  hasAnswer: (qNum: number) => boolean;
  onJumpToQuestion: (qNum: number) => void;
  /** Primary CTA label */
  reviewLabel?: string;
  /**
   * `module:source:activityType` from the submit response, enabling the share
   * control. Absent (or null) on a sitting the server never scored — a mock
   * run, or a submit whose response carried no key — and the control is simply
   * not offered there, because there is nothing the server can vouch for.
   */
  sessionKey?: string | null;
};

/**
 * The post-submit score report for full Listening / Reading papers.
 *
 * Reading and Listening share it, so edit here only — and the sheet itself
 * (`ScoreReport.tsx`) is shared one route further with the drill runner, which
 * is why nothing about the paper's identity is hard-coded below.
 *
 * Everything printed here is computed from what this component was already
 * handed: `src/lib/exam-report.ts` turns the groups off the `CambridgeTest`
 * and a per-question verdict into the two breakdowns, so the by-type table
 * and the next step cost nothing on the wire.
 */
export function ExamResultsDialog({
  open,
  onOpenChange,
  skill,
  masthead,
  moduleLabel,
  testLabel,
  candidateId,
  noBandNote,
  score,
  total,
  band,
  timeUsedSeconds,
  markedCount,
  questionStart,
  questionCount,
  runs,
  groups,
  isCorrect,
  hasAnswer,
  onJumpToQuestion,
  reviewLabel = "Review answers",
  sessionKey = null,
}: ExamResultsDialogProps) {
  if (score === null) return null;

  const questions = buildQuestions({
    start: questionStart,
    count: questionCount,
    groups,
    markOf: (q) => (!hasAnswer(q) ? "blank" : isCorrect(q) ? "correct" : "wrong"),
  });
  const { blank } = countMarks(questions);
  const typeRows = tallyTypes(questions, skill);
  const weakest = weakestTally(typeRows);

  // Reading only. The recording sets the pace on a listening paper, so timing
  // a candidate against a tape they cannot speed up is feedback on nothing
  // they control — the same reason `drill-pace.ts` excludes it. And the
  // verdict comes from that module rather than from a band computed here:
  // the first version of this said "inside the 60-minute allowance" for a
  // 68-minute paper, because it conflated the 20% tolerance with the
  // allowance itself.
  const pace =
    skill === "reading"
      ? paceVerdict(timeUsedSeconds, questionCount, total > 0 ? score / total : 0, {
          wholePaper: questionCount >= 40,
        })
      : null;

  const jump = (qNum: number) => {
    onOpenChange(false);
    // Let the dialog unmount before scrolling the paper underneath it.
    setTimeout(() => onJumpToQuestion(qNum), 100);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Popup
          className="fixed inset-0 z-[200] outline-none"
          // The sheet carries its own frame and backdrop; Base UI's popup is
          // only the focus trap and the Escape handler here.
          render={<div />}
        >
          <ReportDesk
            onDismiss={() => onOpenChange(false)}
            // One button, because "Close" and "Review answers" were two
            // controls doing the same thing. Escape and the backdrop close
            // it, and the navigator's Results block reopens it — which is
            // what the footnote used to have to explain.
            actions={
              <>
                {/* Share sits before Review and wraps to its own row when it
                    opens: the sheet it expands into is a block, not a button,
                    and squeezing it onto the same line as the primary action
                    would push that action off the right edge on a phone. */}
                <ShareResultButton
                  sessionKey={sessionKey}
                  moduleLabel={moduleLabel}
                  testLabel={testLabel}
                  className={REPORT_ACTION_GHOST}
                />
                <button type="button" onClick={() => onOpenChange(false)} className={REPORT_ACTION}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {reviewLabel}
                </button>
              </>
            }
          >
            <ReportSheet
              masthead={masthead}
              serial={candidateId}
              title="Test Report Form"
              meta={[
                moduleLabel,
                testLabel,
                timeUsedSeconds > 0 ? formatSpent(timeUsedSeconds) : "Time not recorded",
              ]}
              footnote="Estimated band — a raw-score conversion, not an official IELTS result. Tap any question number to reopen it."
            >
              <Dialog.Title className="sr-only">
                {moduleLabel} results — {score} of {total}
              </Dialog.Title>

              {/* The result, and directly under it the two sentences that
                  qualify it. Both used to be sections of their own: pace had a
                  heading whose aside repeated the sentence below it, and the
                  blank note was a bordered paragraph restating a count the
                  panel had already printed. */}
              {/* The figures, and directly under them the two sentences that
                  qualify them. Both used to be sections of their own: pace had
                  a heading whose aside repeated the sentence below it, and the
                  blank note was a bordered paragraph restating a count the
                  row had already printed. */}
              <ReportBandBox
                band={band}
                score={score}
                total={total}
                questions={questions}
                noBandNote={noBandNote}
                notes={
                  <>
                    {pace && <ReportNote lead={pace.headline}>{pace.detail}</ReportNote>}
                    {/* A blank is the one certain zero on an IELTS paper, and
                        it is the cheapest mark on the sheet to recover. */}
                    {blank > 0 && (
                      <ReportNote lead="A guess is free.">
                        IELTS carries no penalty for a wrong answer, and a blank never scores.
                      </ReportNote>
                    )}
                  </>
                }
              />

              {/* What the band opens, straight under the band itself: the
                  answer to "is this good?" in universities, not adjectives. */}
              {band != null && band > 0 && (
                <BandUnlocks band={band} skill={skill} score={score} total={total} />
              )}

              {/* The run scores print on each block's own header, so there is
                  no "Marks by passage" table under this one. Flagged rides on
                  the strip here rather than taking a figure cell: it is a note
                  about this grid, not a fifth measurement of the result. */}
              <ReportBlock
                heading="Answer sheet"
                aside={
                  markedCount > 0
                    ? `${markedCount} flagged · tap to reopen`
                    : "Tap a number to reopen it"
                }
              >
                <ReportAnswerSheet questions={questions} runs={runs} onJumpToQuestion={jump} />
              </ReportBlock>

              {typeRows.length > 0 && (
                <ReportBlock heading="By question type" aside="Weakest first">
                  <ReportTallyTable
                    label="Question type"
                    rows={typeRows}
                    markWeakest={weakest?.key}
                  />
                </ReportBlock>
              )}

              {/* Last, at the foot of the form: the thing you do after reading
                  it. */}
              {weakest && (
                <ReportNextStep
                  heading="Work on this next"
                  body={`${weakest.label} cost you ${weakest.total - weakest.correct} mark${
                    weakest.total - weakest.correct === 1 ? "" : "s"
                  }. ${getTypeCoaching(weakest.key as never, skill).improve}`}
                  href={drillHref(weakest.key as never, skill)}
                  hrefLabel={`Practise ${questionTypeLabel(weakest.key as never, skill)}`}
                />
              )}
            </ReportSheet>
          </ReportDesk>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
