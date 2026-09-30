"use client";

/**
 * The score report — the card a finished paper is handed back on.
 *
 * It used to be a **ruled form**: full-bleed header strips, hairline figure
 * cells, a tally table with named columns. That was a deliberate design and it
 * was the better *document*. It is gone, on purpose, because the product had
 * two report designs at once — this form for Reading, Listening and drills,
 * and a rounded card with a band pill and gradient meters for the writing and
 * speaking AI feedback. A reader who sat a listening paper and then a writing
 * paper was handed two documents with no part in common.
 *
 * One of them had to go, and the card won: three of the four reports are read
 * once, on a phone, right after submitting, and then closed. The form's one
 * real advantage — printing — is kept, because `.score-report` still carries
 * the print rules in `globals.css`.
 *
 * So this file now draws the *contents* of a report — the figure tiles, the
 * marked answer grid, the by-type breakdown — with the pieces in
 * `ReportCard.tsx` around them. Edit the paint there; edit what a paper's
 * result actually says here.
 *
 * Rules kept from the form, each of which was the thing being got wrong at the
 * time:
 *
 *   - **Nothing is printed twice.** The accuracy percentage went (it is the
 *     raw score restated), and so did "Marks by passage" — the answer sheet
 *     already prints `11/13` on every run header. The drill runner's "Marks by
 *     drill" went the same way; its one extra column, the time on each drill,
 *     rides on the run header as `run.note`.
 *   - **One face, Geist, at the app's sizes**, and the app's colours
 *     (`foreground` / `muted` / `border` / `surface`). No `font-display`:
 *     Fraunces is loaded by the exam layout only, so a report that reached for
 *     it wore a different face on `/drills` than in `/tests`.
 *   - **A blank cell is blank.** Correct and wrong are marks drawn *in* the
 *     cell; an unanswered question gets a dashed cell and nothing in it,
 *     because that is what it was.
 *   - **The buttons are not on the card.** The desk's own controls go on a
 *     strip below it, on a backdrop dark enough to read them against.
 *
 * Two callers: `ExamResultsDialog` (full papers) and the drill runner. Their
 * props did not change when the form became a card.
 */

import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  bandTone,
  MARK_BAD,
  MARK_OK,
  NUMS,
  TONE_NEUTRAL,
  type Tone,
  ReportCard,
  ReportCardBody,
  ReportFootnote,
  ReportMeter,
  ReportPanel,
  ReportSection,
} from "./ReportCard";
import {
  countMarks,
  questionsInRun,
  tallyRuns,
  type ReportMark,
  type ReportQuestion,
  type ReportRun,
  type ReportTally,
} from "@/lib/exam-report";

/**
 * The note line and the tone scale live with the card, not here — a pace
 * verdict on a reading paper and a criterion comment on an essay are the same
 * kind of sentence and must look it.
 */
export { ReportNote } from "./ReportCard";

/** The one line of caps on the card: the masthead. */
const MASTHEAD = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted";

/* ------------------------------------------------------------------ */
/* The card                                                            */
/* ------------------------------------------------------------------ */

/**
 * The report itself.
 *
 * The header is three lines and no more: who issued it, what it is, and one
 * wrapped line of context. That line replaced a four-cell `<dl>` of
 * label/value pairs — 4 facts in a 2×2 grid, ruled off, 105px tall — which
 * read as a table that had lost its rules and pushed the band below the fold
 * on a phone.
 *
 * `.score-report` is not styling: `globals.css` hangs the print rules off it.
 */
export function ReportSheet({
  masthead,
  serial,
  title,
  meta,
  footnote,
  children,
  className,
}: {
  /** Small caps line above the title — who issued this. */
  masthead: string;
  /**
   * Candidate number, set small on the masthead line. It is what makes the
   * report match the paper the reader just sat, and it costs no row of its own.
   */
  serial?: string;
  /** "Test Report Form" / "Practice Record". */
  title: string;
  /** Context, joined with middots: module, test, time. */
  meta: readonly string[];
  footnote: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ReportCard className={cn("score-report hall-rise relative w-full max-w-[680px]", className)}>
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <p className={MASTHEAD}>{masthead}</p>
          {serial && <p className={cn("shrink-0 text-[11px] text-muted", NUMS)}>No. {serial}</p>}
        </div>
        <h2 className="mt-1 text-[22px] font-bold leading-tight tracking-tight text-foreground sm:text-[24px]">
          {title}
        </h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted">
          {meta.map((item, i) => (
            <span key={item} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden>·</span>}
              {item}
            </span>
          ))}
        </p>
      </div>

      <ReportCardBody className="sm:px-6">
        {children}
        <ReportFootnote>{footnote}</ReportFootnote>
      </ReportCardBody>
    </ReportCard>
  );
}

/**
 * A section of the report.
 *
 * Kept as a named export because both callers use it; it is `ReportSection`
 * with the card's own heading treatment, so a section here and a section in
 * the AI examiner panel are the same object.
 */
export function ReportBlock({
  heading,
  aside,
  children,
}: {
  heading: string;
  /** Right-hand note beside the heading. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ReportSection heading={heading} aside={aside}>
      {children}
    </ReportSection>
  );
}

/* ------------------------------------------------------------------ */
/* The figures                                                         */
/* ------------------------------------------------------------------ */

export interface FigureCell {
  label: string;
  value: ReactNode;
  /**
   * The one figure the report is about — set larger, and washed in its own
   * score's tone. A 7/10 announced on a green ground was the first version and
   * it read as congratulation; the tile agrees with the number now.
   */
  lead?: Tone;
  color?: string;
}

/**
 * The row of figures the report opens with.
 *
 * Tiles, not ruled cells. The lead figure wears the same tone wash as the band
 * pill on the AI examiner card, which is what makes "this is your result" read
 * the same on a listening paper as on an essay. The rest sit on `surface` —
 * one step off white, no borders, so four tiles do not read as four boxes.
 */
export function FigureRow({
  cells,
  columns,
  notes,
}: {
  cells: readonly FigureCell[];
  columns: string;
  notes?: ReactNode;
}) {
  return (
    <div>
      <div className={cn("grid gap-2", columns)}>
        {cells.map((c) => (
          <div
            key={c.label}
            className="rounded-xl bg-surface px-3.5 py-2.5"
            style={c.lead ? { background: c.lead.tint } : undefined}
          >
            <p
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted"
              style={c.lead ? { color: c.lead.label } : undefined}
            >
              {c.label}
            </p>
            <p
              className={cn(
                "mt-1 font-bold leading-none tracking-tight text-foreground",
                c.lead ? "stamp-in text-[32px]" : "text-[20px]",
                NUMS,
              )}
              style={c.color ? { color: c.color } : undefined}
            >
              {c.value}
            </p>
          </div>
        ))}
      </div>
      {notes && <div className="mt-3 space-y-1">{notes}</div>}
    </div>
  );
}

/**
 * Band, raw score, and what was missed.
 *
 * `band === null` prints an em dash and says why rather than quietly
 * relabelling the tile to "Accuracy" — a restricted sitting has no band, and
 * an empty tile that explains itself is more honest than a tile measuring
 * something else under the same label.
 */
export function ReportBandBox({
  band,
  score,
  total,
  questions,
  /** Shown under the row when there is no band to print. */
  noBandNote,
  notes,
}: {
  band: number | null;
  score: number;
  total: number;
  questions: readonly ReportQuestion[];
  noBandNote?: string;
  /** `ReportNote` lines set under the row. */
  notes?: ReactNode;
}) {
  const { wrong, blank } = countMarks(questions);
  return (
    <FigureRow
      columns="grid-cols-2 sm:grid-cols-4"
      cells={[
        {
          label: "Band",
          lead: band === null ? TONE_NEUTRAL : bandTone(band),
          value: band !== null ? band.toFixed(1) : "—",
          color: band === null ? "var(--color-muted)" : bandTone(band).hex,
        },
        {
          label: "Raw score",
          value: (
            <>
              {score}
              <span className="text-[15px] font-semibold text-muted"> / {total}</span>
            </>
          ),
        },
        { label: "Wrong", value: wrong, color: wrong > 0 ? MARK_BAD : undefined },
        { label: "Blank", value: blank },
      ]}
      notes={
        <>
          {band === null && noBandNote && (
            <p className="text-[12.5px] leading-snug text-muted">{noBandNote}</p>
          )}
          {notes}
        </>
      }
    />
  );
}

/**
 * The drill set's figures, in the same row.
 *
 * Deliberately not `ReportBandBox` with `band={null}`. A drill set has no band
 * because it is not a paper, which is a different fact from a restricted
 * sitting whose band could not be converted — and printing an em dash where a
 * reader expects their result reads as a failure rather than as a category.
 *
 * The accuracy percentage this used to headline is gone: `7/10` and `70%` are
 * one fact set twice, and the fraction is the one the reader can check against
 * the answer sheet below it.
 */
export function ReportScoreBox({
  correct,
  total,
  questions,
  /** One line of plain-language verdict under the row. */
  caption,
  notes,
}: {
  correct: number;
  total: number;
  questions: readonly ReportQuestion[];
  caption?: string;
  notes?: ReactNode;
}) {
  const { wrong, blank } = countMarks(questions);
  return (
    <FigureRow
      columns="grid-cols-3"
      cells={[
        {
          label: "Score",
          lead: bandTone((correct / Math.max(1, total)) * 9),
          value: (
            <>
              {correct}
              <span className="text-[20px] font-semibold text-muted">/{total}</span>
            </>
          ),
          color: bandTone((correct / Math.max(1, total)) * 9).hex,
        },
        { label: "Wrong", value: wrong, color: wrong > 0 ? MARK_BAD : undefined },
        { label: "Blank", value: blank },
      ]}
      notes={
        <>
          {caption && <p className="text-[12.5px] leading-snug text-muted">{caption}</p>}
          {notes}
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* The answer sheet                                                    */
/* ------------------------------------------------------------------ */

function MarkGlyph({ mark }: { mark: ReportMark }) {
  if (mark === "correct") {
    return (
      <svg
        viewBox="0 0 10 10"
        className="h-2.5 w-2.5 shrink-0"
        style={{ color: MARK_OK }}
        aria-hidden
      >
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
      <svg
        viewBox="0 0 10 10"
        className="h-2.5 w-2.5 shrink-0"
        style={{ color: MARK_BAD }}
        aria-hidden
      >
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

/**
 * Cell fill per mark. Every cell is filled, so the grid reads as one — a run of
 * wrong answers shows as a block of tint rather than as three loose pills.
 */
const MARK_CELL: Record<ReportMark, string> = {
  correct: "border-[#c3e2ce] bg-[#eaf5ee]",
  wrong: "border-[#f0cac5] bg-[#fbeceb]",
  blank: "border-dashed border-border bg-transparent",
};

/**
 * The marked answer sheet, broken on the paper's own runs.
 *
 * Grouping is the cheap half of the analytics and the legible half: a Passage
 * 3 collapse or a Section 4 collapse is the classic shape, and a run header
 * above each block shows it without a chart.
 *
 * The score on the right of each header comes from `tallyRuns`, the same
 * function the deleted "Marks by passage" table used to call. That table is
 * gone because this header is it — printed against the questions it counts
 * rather than fifty lines further down.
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
  const scored = new Map(tallyRuns(questions, runs).map((row) => [row.key, row]));
  return (
    <div className="space-y-3">
      {runs.map((run) => {
        const row = scored.get(run.label);
        if (!row) return null;
        const inRun = questionsInRun(questions, run);
        const tone = bandTone((row.correct / Math.max(1, row.total)) * 9);
        return (
          <div key={run.label}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="min-w-0 truncate text-[11px] font-bold text-foreground">
                {run.label}
                <span className="ml-1.5 font-normal text-muted">
                  Q{run.range[0]}–{run.range[1]}
                  {run.note ? ` · ${run.note}` : ""}
                </span>
              </p>
              <p className={cn("shrink-0 text-[11px] font-bold", NUMS, tone.text)}>
                {row.correct}/{row.total}
              </p>
            </div>
            <div className="mt-1.5 grid grid-cols-8 gap-1 sm:grid-cols-10">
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
/* Breakdown                                                           */
/* ------------------------------------------------------------------ */

/**
 * The by-type breakdown, as meters.
 *
 * This is the same component the writing criteria are drawn with
 * (`ReportMeter`), and that is the whole reason it is not a table any more: a
 * reader who has learnt that a short amber bar is what cost them marks on an
 * essay does not have to learn it again on a reading paper.
 *
 * The deficit is still a number and still named. `7/10` tells you the score;
 * `−3` tells you the cost, which is the figure the next step is about. The bar
 * is what makes the weakest row findable without reading any of them.
 *
 * `label` is no longer drawn as a column head — there are no columns — but it
 * stays in the props because both callers pass it and it names the axis in the
 * section heading above.
 */
export function ReportTallyTable({
  rows,
  markWeakest,
  /** Kept for the callers' sake; the section heading names the axis now. */
  label: _label,
}: {
  rows: readonly ReportTally[];
  /** Row key to emphasise — see `weakestTally`. */
  markWeakest?: string | null;
  label: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const missed = row.total - row.correct;
        return (
          <ReportMeter
            key={row.key}
            name={row.label}
            value={row.correct}
            max={row.total}
            emphasis={markWeakest != null && row.key === markWeakest}
            display={
              <>
                {row.correct}/{row.total}
                {missed > 0 && (
                  <span className="ml-1.5 font-semibold" style={{ color: MARK_BAD }}>
                    −{missed}
                  </span>
                )}
              </>
            }
          />
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Next step                                                           */
/* ------------------------------------------------------------------ */

/**
 * The one thing to do next, and the report's last section.
 *
 * It reads at the foot because that is where the thing you do after reading a
 * result goes — and because a weakness with no route out of it is a diagnosis,
 * the drill for that exact type is one tap away. The button is `bg-foreground`,
 * not the brand green: `--color-primary` is 2.47:1 against white, and this is
 * the one control here that has to be unmissable.
 */
/** The report's one call to action: a dark button with an arrow. */
export function ReportLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-4 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-85"
    >
      {children}
      <span aria-hidden>→</span>
    </Link>
  );
}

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
    <ReportSection heading={heading}>
      <ReportPanel>{body}</ReportPanel>
      {href && hrefLabel && <ReportLink href={href}>{hrefLabel}</ReportLink>}
    </ReportSection>
  );
}

/* ------------------------------------------------------------------ */
/* Chrome around the card                                              */
/* ------------------------------------------------------------------ */

/**
 * The card on a darkened desk, with its actions on a strip underneath.
 *
 * The scroll is on the outer frame rather than inside the card: a result is
 * read top to bottom once, and a card with its own scrollbar and a pinned
 * footer is the panel this screen stopped being. On a short viewport the whole
 * desk scrolls and the buttons come up with the foot of the page.
 *
 * The veil is opaque enough to read white text against. At 55% over a white
 * exam page the ghost buttons on this strip were white-on-near-white and
 * effectively invisible; the fix belongs here rather than on the buttons,
 * because the same veil is what makes the card read as lifted off the page.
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

/** The card's own buttons — chrome, so they are not paper-coloured. */
export const REPORT_ACTION =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-5 text-[13px] font-semibold text-foreground shadow-sm transition-colors hover:bg-surface";
export const REPORT_ACTION_GHOST =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/30 px-4 text-[13px] font-semibold text-white/90 transition-colors hover:border-white/60 hover:bg-white/10 hover:text-white";
