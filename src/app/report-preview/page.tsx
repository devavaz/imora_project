"use client";

/**
 * A desk with both report sheets on it, filled with plausible fake marks.
 *
 * `ScoreReport.tsx` is only ever reached at the end of a 60-minute paper or a
 * finished drill set, which makes it the hardest surface in the app to look
 * at while working on it. This route is how it gets looked at: the same two
 * callers' compositions — `ExamResultsDialog` and the drill runner — rendered
 * side by side on the dark backdrop they really appear over.
 *
 * It is a preview, not a product route: nothing links here, and the numbers
 * below are invented. `/onboarding-preview` exists for the same reason.
 */

import {
  ReportAnswerSheet,
  ReportBandBox,
  ReportBlock,
  ReportNextStep,
  ReportNote,
  ReportScoreBox,
  ReportSheet,
  ReportTallyTable,
  REPORT_ACTION,
  REPORT_ACTION_GHOST,
} from "@/components/exam/ScoreReport";
import { BandUnlocks } from "@/components/exam/BandUnlocks";
import type { ReportQuestion, ReportRun } from "@/lib/exam-report";

/* ── A reading paper that went badly on Passage 3 ── */

const RUNS: ReportRun[] = [
  { label: "Passage 1", range: [1, 13] },
  { label: "Passage 2", range: [14, 26] },
  { label: "Passage 3", range: [27, 40] },
];

const WRONG = new Set([5, 9, 17, 28, 31, 33, 36, 39]);
const BLANK = new Set([37, 40]);

const QS: ReportQuestion[] = Array.from({ length: 40 }, (_, i) => {
  const n = i + 1;
  return {
    number: n,
    mark: BLANK.has(n) ? "blank" : WRONG.has(n) ? "wrong" : "correct",
  };
});

const TYPE_ROWS = [
  { key: "matching_headings", label: "Matching Headings", correct: 3, total: 7 },
  { key: "true_false_not_given", label: "True / False / Not Given", correct: 5, total: 7 },
  { key: "summary_completion", label: "Summary Completion", correct: 6, total: 7 },
  { key: "multiple_choice", label: "Multiple Choice", correct: 7, total: 8 },
  { key: "sentence_completion", label: "Sentence Completion", correct: 9, total: 11 },
];

/* ── A two-drill set of True / False / Not Given ── */

const DRILL_RUNS: ReportRun[] = [
  { label: "Drill 1", range: [1, 5], note: "3m 40s" },
  { label: "Drill 2", range: [6, 10], note: "3m 32s" },
];

const DRILL_QS: ReportQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  number: i + 1,
  mark: i === 2 || i === 7 ? "wrong" : i === 9 ? "blank" : "correct",
}));

/** The desk `ReportDesk` draws, without the fixed positioning or the portal. */
function Desk({ label, actions, children }: {
  label: string;
  actions: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-[#0f172a]/90 p-4 sm:p-8">
      <p className="mb-4 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-white/50">
        {label}
      </p>
      <div className="flex flex-col items-center gap-4">
        {children}
        <div className="flex w-full max-w-[680px] flex-wrap items-center justify-end gap-2.5">
          {actions}
        </div>
      </div>
    </section>
  );
}

export default function ReportPreviewPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-[780px] space-y-10">
        <header>
          <h1 className="text-[22px] font-bold tracking-tight text-foreground">
            Score report — preview
          </h1>
          <p className="mt-1 text-[13px] leading-snug text-muted">
            Both sheets from <code className="text-foreground">ScoreReport.tsx</code>, with invented
            marks, on the backdrop they really appear over. Nothing links here.
          </p>
        </header>

        <Desk
          label="After a full paper · /tests"
          actions={
            <>
              <button type="button" className={REPORT_ACTION_GHOST}>
                Share result
              </button>
              <button type="button" className={REPORT_ACTION}>
                ← Review answers
              </button>
            </>
          }
        >
          <ReportSheet
            masthead="Imora · IELTS Academic practice"
            serial="IM-4821"
            title="Test Report Form"
            meta={["Reading", "Cambridge 19 · Test 3", "58 min"]}
            footnote="Estimated band — a raw-score conversion, not an official IELTS result. Tap any question number to reopen it."
          >
            <ReportBandBox
              band={6.5}
              score={30}
              total={40}
              questions={QS}
              notes={
                <>
                  <ReportNote lead="58 min — inside the allowance.">
                    You finished with 2 minutes to spare on a 60-minute paper.
                  </ReportNote>
                  <ReportNote lead="A guess is free.">
                    IELTS carries no penalty for a wrong answer, and a blank never scores.
                  </ReportNote>
                </>
              }
            />

            <BandUnlocks band={6.5} skill="reading" score={30} total={40} />

            <ReportBlock heading="Answer sheet" aside="3 flagged · tap to reopen">
              <ReportAnswerSheet questions={QS} runs={RUNS} onJumpToQuestion={() => {}} />
            </ReportBlock>

            <ReportBlock heading="By question type" aside="Weakest first">
              <ReportTallyTable
                label="Question type"
                rows={TYPE_ROWS}
                markWeakest="matching_headings"
              />
            </ReportBlock>

            <ReportNextStep
              heading="Work on this next"
              body="Matching Headings cost you 4 marks. Read the paragraph's first and last sentence before the middle — the heading is usually stated there."
              href="/drills/matching-headings"
              hrefLabel="Practise Matching Headings"
            />
          </ReportSheet>
        </Desk>

        <Desk
          label="After a drill set · /drills"
          actions={
            <>
              <button type="button" className={REPORT_ACTION_GHOST}>
                All drills
              </button>
              <button type="button" className={REPORT_ACTION_GHOST}>
                Review answers
              </button>
              <button type="button" className={REPORT_ACTION}>
                Try again
              </button>
            </>
          }
        >
          <ReportSheet
            masthead="Imora · IELTS drills"
            serial="IM-4821"
            title="Practice Record"
            meta={["True / False / Not Given", "2 drills", "7m 12s"]}
            footnote="Accuracy on one question type, not a band — a band needs the whole 40-question paper."
          >
            <ReportScoreBox
              correct={7}
              total={10}
              questions={DRILL_QS}
              caption="Solid — a couple of slips to tighten."
              notes={
                <ReportNote lead="43s a question — faster than exam pace.">
                  Exam pace on this type is about 60 seconds a question.
                </ReportNote>
              }
            />

            <ReportBlock heading="Answer sheet">
              <div className="space-y-3">
                {DRILL_RUNS.map((run, i) => (
                  <ReportAnswerSheet
                    key={run.label}
                    questions={DRILL_QS.slice(i * 5, i * 5 + 5)}
                    runs={[run]}
                  />
                ))}
              </div>
            </ReportBlock>

            <ReportNextStep
              heading="How to improve on True / False / Not Given"
              body="Not Given means the passage is silent, not that it disagrees. Ask whether the text says anything at all about the claim before you decide."
            />
          </ReportSheet>
        </Desk>
      </div>
    </main>
  );
}
