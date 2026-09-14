"use client";

/**
 * The score report — the sheet a finished paper is handed back on.
 *
 * It is still paper: one sheet on a darkened desk, ruled sections, tabular
 * figures, and the actions on a strip below rather than welded to its bottom
 * edge. What changed is the type and the palette. The first cut set the sheet
 * in a register of its own — warm cream stock, taupe ink, 10px letterspaced
 * caps on every label, dot leaders down the metadata block — and next to the
 * rest of the app that reads as a different typeface even though every word
 * of it is Geist. It is the same face at a size and colour nothing else uses.
 *
 * So the sheet now speaks the app's type system:
 *
 *   - **One face, Geist, at the app's sizes.** 13px body, 12px meta, 11px
 *     section labels. No `font-display`: Fraunces is loaded by the exam
 *     layout only, so a sheet that reached for it wore a different face on
 *     `/drills` than in `/tests` — and a serif band figure was the single
 *     loudest thing marking this screen as not-the-app.
 *   - **The app's colours.** `foreground` / `muted` / `border`, not the
 *     Examination Hall's `ink` / `ink-faint` / `rule`. The exam shell is a
 *     facsimile of someone else's player; the report is ours.
 *   - **Sentence case.** Section headings read "Answer sheet", not
 *     "ANSWER SHEET" at 10px on 0.14em. Uppercase survives only on the
 *     masthead, where it is a single line of identity.
 *   - **Ornament is not information.** The paper grain, the double rule and
 *     the dotted leaders all went; they cost a reading of the numbers and
 *     bought a texture.
 *
 * Rules the parts below still keep, each of which was the thing being got
 * wrong before:
 *
 *   - **A form rules columns; it does not draw gradients.** There is no
 *     progress bar and no filled accent tile. The figure is set large, the
 *     counts sit in a ruled strip, and the breakdowns are ruled tables.
 *   - **A blank cell is blank.** Correct and wrong are marks drawn *in* the
 *     cell; an unanswered question gets a dashed border and nothing in it,
 *     because that is what it was.
 *   - **The buttons are not on the sheet.** They go on a strip below it, on
 *     the backdrop — and the backdrop is dark enough to read them against,
 *     which it was not: white-on-white ghost buttons over a 55%-opaque veil
 *     laid on a white exam page are invisible.
 *
 * Two callers: `ExamResultsDialog` (full papers) and the drill runner.
 */

import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  countMarks,
  questionsInRun,
  type ReportMark,
  type ReportQuestion,
  type ReportRun,
  type ReportTally,
} from "@/lib/exam-report";

/* ------------------------------------------------------------------ */
/* The sheet                                                           */
/* ------------------------------------------------------------------ */

/**
 * Section headings. Sentence case at a size the eye reads without effort —
 * the app labels a card "Choose a question type", not "CHOOSE A QUESTION
 * TYPE".
 */
const HEADING = "text-[12px] font-semibold text-foreground";
/** The one line of caps on the sheet: the masthead. */
const MASTHEAD = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted";
/** Anything with a digit in it lines up. */
const NUMS = "tabular-nums [font-variant-numeric:tabular-nums]";

/**
 * Correct / wrong, in the two colours the reader has just spent an hour
 * looking at — `cd-questions.tsx` marks a reviewed answer with exactly these.
 * The brand green is deliberately not used: `--color-primary` is 2.47:1 on
 * white and these are figures to be read, not a logo.
 */
const OK = "#1a7f45";
const BAD = "#c0392b";

export interface ReportMetaItem {
  label: string;
  value: ReactNode;
}

/**
 * The paper itself.
 *
 * `overflow-hidden` keeps the corner radius from being squared off by the
 * full-bleed rules inside.
 */
export function ReportSheet({
  masthead,
  title,
  meta,
  footnote,
  children,
  className,
}: {
  /** Small caps line above the title — who issued this. */
  masthead: string;
  /** "Test Report Form" / "Practice Record". */
  title: string;
  meta: readonly ReportMetaItem[];
  footnote: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "score-report hall-rise relative w-full max-w-[680px] overflow-hidden bg-white text-foreground",
        "rounded-2xl border border-border",
        // A sheet on a desk, not a glass panel floating over one: one wide
        // soft shadow underneath and nothing else.
        "shadow-[0_18px_44px_-16px_rgba(15,23,42,0.35)]",
        className,
      )}
    >
      <div className="px-5 py-5 sm:px-7 sm:py-6">
        {/* Masthead */}
        <p className={MASTHEAD}>{masthead}</p>
        <h2 className="mt-0.5 text-[21px] font-bold leading-tight tracking-tight text-foreground sm:text-[23px]">
          {title}
        </h2>

        {/* Metadata. Label over value, in columns — a form field, without the
            typewriter leader that used to run between the two. */}
        {/* Label and value on one line, two pairs to a row. Stacked in four
            columns this block ran 105px to carry four short facts — an eighth
            of the sheet — and the four-up grid also left only ~136px a cell,
            which ellipsised "True / False / Not Given" to "True / False / Not
            Gi…": the one field on the form nobody can guess the rest of. */}
        <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-1.5 border-t border-border pt-3 sm:grid-cols-2">
          {meta.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-3 text-[12px]">
              <dt className="shrink-0 text-muted">{item.label}</dt>
              <dd className={cn("min-w-0 truncate font-semibold text-foreground", NUMS)}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 space-y-4">{children}</div>

        <p className="mt-5 border-t border-border pt-2.5 text-[11px] leading-snug text-muted">
          {footnote}
        </p>
      </div>
    </div>
  );
}

/** A hairline-headed block on the sheet. */
export function ReportBlock({
  heading,
  aside,
  children,
}: {
  heading: string;
  /** Right-hand note on the heading rule. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 border-b border-border pb-1.5">
        <h3 className={HEADING}>{heading}</h3>
        {aside && <span className="text-[11px] text-muted">{aside}</span>}
      </div>
      <div className="pt-2.5">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The figure                                                          */
/* ------------------------------------------------------------------ */

/** The big number and the two beside it — shared by the band and drill boxes. */
function FigureRow({
  lead,
  stats,
  note,
}: {
  lead: ReactNode;
  stats: ReadonlyArray<{ label: string; value: ReactNode }>;
  note?: ReactNode;
}) {
  // One row, three columns: the figure, the supporting numbers, then the
  // sentence. The note used to sit *under* the numbers, which left the right
  // half of the panel empty and the one line of plain English on the sheet
  // set smallest and last.
  return (
    <div className="flex flex-wrap items-center gap-x-7 gap-y-3 rounded-xl bg-surface px-4 py-3">
      {lead}
      {stats.map((s) => (
        <div key={s.label}>
          <p className="text-[11px] text-muted">{s.label}</p>
          <p
            className={cn(
              "mt-0.5 text-[22px] font-bold leading-none tracking-tight text-foreground",
              NUMS,
            )}
          >
            {s.value}
          </p>
        </div>
      ))}
      {note && (
        <p className="min-w-[9rem] flex-1 text-[13px] leading-snug text-muted">{note}</p>
      )}
    </div>
  );
}

/**
 * The band.
 *
 * `band === null` prints an em dash and says why rather than quietly
 * relabelling the box to "Accuracy" — a restricted sitting has no band, and
 * an empty box that explains itself is both more honest and more form-like
 * than a box measuring something else under the same heading.
 */
export function ReportBandBox({
  band,
  score,
  total,
  /** Shown beside the figure when there is no band to print. */
  noBandNote,
}: {
  band: number | null;
  score: number;
  total: number;
  noBandNote?: string;
}) {
  return (
    <FigureRow
      lead={
        <div className="stamp-in">
          <p className="text-[11px] text-muted">Band</p>
          <p
            className={cn(
              "font-bold leading-none tracking-tight text-foreground",
              band !== null ? "mt-1 text-[46px]" : "mt-1.5 text-[34px] text-muted",
              NUMS,
            )}
          >
            {band !== null ? band.toFixed(1) : "—"}
          </p>
        </div>
      }
      stats={[
        {
          label: "Raw score",
          value: (
            <>
              {score}
              <span className="text-[15px] font-medium text-muted"> / {total}</span>
            </>
          ),
        },
        {
          label: "Accuracy",
          value: (
            <>
              {total > 0 ? Math.round((score / total) * 100) : 0}
              <span className="text-[15px] font-medium text-muted">%</span>
            </>
          ),
        },
      ]}
      note={band === null ? noBandNote : undefined}
    />
  );
}

/**
 * The drill set's figure: accuracy, in the same frame.
 *
 * Deliberately not `ReportBandBox` with `band={null}`. A drill set has no
 * band because it is not a paper, which is a different fact from a
 * restricted sitting whose band could not be converted — and printing an em
 * dash where a reader expects their result reads as a failure rather than as
 * a category.
 */
export function ReportScoreBox({
  correct,
  total,
  caption,
}: {
  correct: number;
  total: number;
  /** One line of plain-language verdict beside the figure. */
  caption?: string;
}) {
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  return (
    <FigureRow
      lead={
        <div className="stamp-in">
          <p className="text-[11px] text-muted">Accuracy</p>
          <p
            className={cn(
              "mt-1 text-[46px] font-bold leading-none tracking-tight text-foreground",
              NUMS,
            )}
          >
            {accuracy}
            <span className="text-[22px] font-semibold text-muted">%</span>
          </p>
        </div>
      }
      stats={[
        {
          label: "Raw score",
          value: (
            <>
              {correct}
              <span className="text-[15px] font-medium text-muted"> / {total}</span>
            </>
          ),
        },
      ]}
      note={caption}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Counts                                                              */
/* ------------------------------------------------------------------ */

/**
 * Correct / incorrect / blank — one line, not a ruled strip.
 *
 * The strip version stacked a label over a 19px figure in three bordered
 * cells and cost 56px to carry three small integers, one of which (`correct`)
 * the figure block above it has already printed as the numerator of the raw
 * score. Set inline it is 20px and reads at the same glance, because the
 * colour is doing the sorting rather than the rules.
 */
export function ReportCounts({
  questions,
  flagged,
}: {
  questions: readonly ReportQuestion[];
  /** Only rendered above zero — a flagged tally of nothing is noise. */
  flagged?: number;
}) {
  const { correct, wrong, blank } = countMarks(questions);
  const cells: Array<{ label: string; value: number; color?: string }> = [
    { label: "correct", value: correct, color: OK },
    // "wrong", not "incorrect": it is what the screen this replaced said.
    { label: "wrong", value: wrong, color: BAD },
    { label: "blank", value: blank },
  ];
  if (flagged && flagged > 0) {
    cells.push({ label: "flagged", value: flagged, color: "#b08a3e" });
  }
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[13px] text-muted">
      {cells.map((c) => (
        <span key={c.label}>
          <b
            className={cn("text-[15px] font-bold text-foreground", NUMS)}
            style={c.color ? { color: c.color } : undefined}
          >
            {c.value}
          </b>{" "}
          {c.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The answer sheet                                                    */
/* ------------------------------------------------------------------ */

function MarkGlyph({ mark }: { mark: ReportMark }) {
  if (mark === "correct") {
    return (
      <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" style={{ color: OK }} aria-hidden>
        <path
          d="M1 5.4 L3.7 8.2 L9 1.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (mark === "wrong") {
    return (
      <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" style={{ color: BAD }} aria-hidden>
        <path
          d="M1.6 1.6 L8.4 8.4 M8.4 1.6 L1.6 8.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  // Blank: nothing is drawn. The dashed cell is the statement.
  return null;
}

const MARK_TITLE: Record<ReportMark, string> = {
  correct: "Correct",
  wrong: "Incorrect",
  blank: "Unanswered",
};

/** Cell fill per mark — a tint, so a run of wrong answers is visible at a glance. */
const MARK_CELL: Record<ReportMark, string> = {
  correct: "border-transparent bg-[#eaf5ee]",
  wrong: "border-transparent bg-[#fbeceb]",
  blank: "border-dashed border-border bg-transparent",
};

/**
 * The marked answer sheet, broken on the paper's own runs.
 *
 * Grouping is the cheap half of the analytics and the legible half: a
 * Passage 3 collapse or a Section 4 collapse is the classic shape, and a run
 * label above each block shows it without a chart.
 */
export function ReportAnswerSheet({
  questions,
  runs,
  onJumpToQuestion,
}: {
  questions: readonly ReportQuestion[];
  runs: readonly ReportRun[];
  /** Omit to render the sheet as a record rather than as navigation. */
  onJumpToQuestion?: (qNum: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      {runs.map((run) => {
        const inRun = questionsInRun(questions, run);
        if (inRun.length === 0) return null;
        const got = inRun.filter((q) => q.mark === "correct").length;
        return (
          <div key={run.label}>
            <div className="flex items-baseline justify-between gap-2 pb-1.5">
              <p className="text-[11px] font-semibold text-foreground">
                {run.label}
                <span className="ml-1.5 font-normal text-muted">
                  Q{run.range[0]}–{run.range[1]}
                </span>
              </p>
              <p className={cn("text-[11px] font-semibold text-muted", NUMS)}>
                {got}/{inRun.length}
              </p>
            </div>
            <div className="grid grid-cols-8 gap-1 sm:grid-cols-10">
              {inRun.map((q) => {
                const cell = (
                  <>
                    <span className={cn("text-[11px] font-semibold text-foreground", NUMS)}>
                      {q.number}
                    </span>
                    <MarkGlyph mark={q.mark} />
                  </>
                );
                const shell = cn(
                  "flex h-[26px] items-center justify-center gap-1 rounded-md border",
                  MARK_CELL[q.mark],
                );
                const title = `Q${q.number}: ${MARK_TITLE[q.mark]}`;
                return onJumpToQuestion ? (
                  <button
                    key={q.number}
                    type="button"
                    onClick={() => onJumpToQuestion(q.number)}
                    className={cn(shell, "transition-opacity hover:opacity-70")}
                    title={title}
                    aria-label={`Question ${q.number}, ${MARK_TITLE[q.mark]}`}
                  >
                    {cell}
                  </button>
                ) : (
                  <div key={q.number} className={shell} title={title} aria-label={title}>
                    {cell}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Breakdown tables                                                    */
/* ------------------------------------------------------------------ */

/**
 * A ruled tally table.
 *
 * The deficit is printed as `−2` beside the fraction rather than drawn as a
 * bar: the reader needs to know how many marks a type cost them, and a form
 * states a number.
 */
export function ReportTallyTable({
  rows,
  markWeakest,
}: {
  rows: readonly ReportTally[];
  /** Row key to mark as the finding — see `weakestTally`. */
  markWeakest?: string | null;
}) {
  if (rows.length === 0) return null;
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const missed = row.total - row.correct;
        const weak = markWeakest != null && row.key === markWeakest;
        return (
          <li key={row.key} className="flex items-baseline gap-3 py-1.5 text-[13px] first:pt-0">
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                weak ? "font-semibold text-foreground" : "text-muted",
              )}
            >
              {weak && (
                <span aria-hidden className="mr-1" style={{ color: BAD }}>
                  ▸
                </span>
              )}
              {row.label}
            </span>
            <span className={cn("shrink-0 font-semibold text-foreground", NUMS)}>
              {row.correct}/{row.total}
            </span>
            <span
              className={cn("w-8 shrink-0 text-right text-[12px]", NUMS)}
              style={{ color: BAD }}
            >
              {missed > 0 ? `−${missed}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Next step                                                           */
/* ------------------------------------------------------------------ */

/**
 * The one thing to do next.
 *
 * This is what the old modal had no version of: it reported a score and
 * offered "Close & review answers". A weakness with no route out of it is a
 * diagnosis, and the drill for that exact type is one link away.
 */
export function ReportNextStep({
  heading,
  body,
  href,
  hrefLabel,
}: {
  heading: string;
  body: string;
  href?: string | null;
  hrefLabel?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <p className={HEADING}>{heading}</p>
      <p className="mt-1 text-[13px] leading-snug text-muted">{body}</p>
      {href && hrefLabel && (
        <Link
          href={href}
          className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {hrefLabel}
          <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chrome around the sheet                                             */
/* ------------------------------------------------------------------ */

/**
 * The sheet on a darkened desk, with its actions on a strip underneath.
 *
 * The scroll is on the outer frame rather than inside the sheet: paper does
 * not scroll internally, and a sheet with its own scrollbar and a pinned
 * footer is the card this screen stopped being. On a short viewport the whole
 * desk scrolls and the buttons come up with the foot of the page — which is
 * also where they are on a printed form.
 *
 * The veil is opaque enough to read white text against. At 55% over a white
 * exam page the ghost buttons on this strip were white-on-near-white and
 * effectively invisible; the fix belongs here rather than on the buttons,
 * because the same veil is what makes the sheet read as lifted off the page.
 */
export function ReportDesk({
  onDismiss,
  actions,
  children,
}: {
  /** Backdrop click and the close control. */
  onDismiss: () => void;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain">
      <div
        className="fixed inset-0 bg-[#0f172a]/70 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={onDismiss}
        aria-hidden
      />
      <div className="relative flex min-h-full flex-col items-center justify-center gap-4 p-4 sm:p-6">
        {children}
        <div className="report-actions flex w-full max-w-[680px] flex-wrap items-center justify-end gap-2.5">
          {actions}
        </div>
      </div>
    </div>
  );
}

/** The sheet's own buttons — chrome, so they are not paper-coloured. */
export const REPORT_ACTION =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-5 text-[13px] font-semibold text-foreground shadow-sm transition-colors hover:bg-surface";
export const REPORT_ACTION_GHOST =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/30 px-4 text-[13px] font-semibold text-white/90 transition-colors hover:border-white/60 hover:bg-white/10 hover:text-white";
