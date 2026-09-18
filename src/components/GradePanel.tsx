"use client";

import { Sparkle, Lightbulb, Warning, CircleNotch, ArrowUpRight } from "@phosphor-icons/react";
import Link from "next/link";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";
import { ProPaywall } from "@/components/ProPaywall";
import {
  bandTone,
  ReportBullets,
  ReportCard,
  ReportCardBody,
  ReportCardHeader,
  ReportFigurePill,
  ReportFootnote,
  ReportMeter,
  ReportPanel,
  ReportSection,
} from "@/components/exam/ReportCard";

/**
 * The AI examiner's report on one written or spoken answer.
 *
 * The card, the band pill, the meters and the tinted panels all come from
 * `exam/ReportCard.tsx`, which is also what the Reading / Listening score
 * report and the drill practice record are drawn with. That sharing is the
 * point: a reader gets the same document back whichever paper they just sat.
 *
 * This file used to paint itself with `.imora-landing`-scoped classes
 * (`t-ink`, `t-faint`, `bg-paper-2`, `bg-tint`, `border-line`). Every caller
 * renders it inside a dialog portal at the document body, where that scope
 * does not reach — so the ink, the tints and the hairlines were all silently
 * dropping to browser defaults. The shared primitives are on `:root` tokens
 * and cannot regress that way.
 */
/**
 * Not every "error" is a failure, and the difference is what the reader is
 * asked to do next.
 *
 * "Couldn't grade this response" means *we* broke and you should retry. An
 * answer too short to mark, a budget that has run out, a grader that is
 * switched off — none of those are that, and the amber failure card on top of
 * them teaches the reader to keep pressing a button that will never work. They
 * get a plain notice with the actual sentence instead.
 */
function errorKind(error?: string | null): "notice" | "failure" {
  const m = (error || "").toLowerCase();
  const isNotice =
    m.includes("not configured") ||
    m.includes("too short") ||
    m.includes("at least 20 characters") ||
    m.includes("limit reached") ||
    m.includes("temporarily unavailable") ||
    m.includes("switched off") ||
    m.includes("couldn't hear enough speech");
  return isNotice ? "notice" : "failure";
}

export default function GradePanel({
  status,
  grade,
  error,
  proOnly = false,
  mock = false,
  title = "AI Examiner Report",
}: {
  status: GradeStatus;
  grade: GradeResult | null;
  error?: string | null;
  /** The refusal was the free tier meeting a Pro feature, not a failure. */
  proOnly?: boolean;
  /**
   * The numbers came from the stand-in examiner, not a model — AI grading is
   * switched off. Labelled on the card, because an unlabelled fake band is the
   * worst thing this product could print.
   */
  mock?: boolean;
  title?: string;
}) {
  if (status === "loading") {
    return (
      <ReportCard className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <CircleNotch size={28} className="animate-spin text-primary" weight="bold" />
        <p className="text-sm font-bold text-foreground">Grading your response…</p>
        <p className="text-xs text-muted">
          An AI examiner is scoring against the IELTS band descriptors.
        </p>
      </ReportCard>
    );
  }

  if (status === "error") {
    // A free account hitting the gate has not had anything go wrong — the
    // amber "couldn't grade this" card reads as a bug and teaches the reader
    // to retry. Show them the offer instead.
    if (proOnly) {
      return (
        <ProPaywall
          variant="inline"
          title="AI feedback is a Pro feature"
          description={
            error ||
            "Upgrade to get an instant band score and line-by-line fixes on every answer."
          }
          freeHint="Your response was saved — it's here whenever you upgrade."
        />
      );
    }

    // A notice states the reason and stops. No warning colour, no heading
    // announcing a fault, and nothing telling the reader to try again when
    // trying again is not what will help.
    if (errorKind(error) === "notice") {
      return (
        <ReportCard className="p-5">
          <p className="text-[13px] leading-relaxed text-muted">
            {error || "This response wasn't graded."}
          </p>
          <p className="mt-1.5 text-xs text-muted">Your response was saved.</p>
        </ReportCard>
      );
    }

    return (
      <div className="flex items-start gap-3 rounded-[22px] border border-amber-200/70 bg-amber-50/70 p-5">
        <Warning size={20} weight="duotone" className="mt-0.5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-bold text-foreground">Couldn&apos;t grade this response</p>
          <p className="mt-1 text-xs text-muted">
            {error || "Please try again in a moment."}
          </p>
        </div>
      </div>
    );
  }

  if (status !== "done" || !grade) return null;

  const tone = bandTone(grade.band);
  const short =
    typeof grade.wordCount === "number" &&
    typeof grade.wordMinimum === "number" &&
    grade.wordCount < grade.wordMinimum;

  return (
    <ReportCard>
      <ReportCardHeader
        icon={<Sparkle size={16} weight="duotone" className="text-primary" />}
        title={title}
        figure={<ReportFigurePill label="Band" value={grade.band.toFixed(1)} tone={tone} />}
      />

      <ReportCardBody>
        {/* Length — counted, not estimated. Under-length is the one band-capping
            fault a candidate can fix with certainty before the next attempt, so
            it is stated as a number rather than left inside a comment. */}
        {typeof grade.wordCount === "number" && typeof grade.wordMinimum === "number" && (
          <ReportPanel
            tone={short ? "warn" : "neutral"}
            className="flex items-center justify-between gap-3 py-2.5 text-[12px]"
          >
            <span className="shrink-0 whitespace-nowrap font-bold text-foreground">
              {grade.wordCount} {grade.wordCount === 1 ? "word" : "words"}
            </span>
            <span className={short ? "" : "text-muted"}>
              {short
                ? `Under the ${grade.wordMinimum}-word minimum — this caps your first criterion.`
                : `Minimum ${grade.wordMinimum} met`}
            </span>
          </ReportPanel>
        )}

        {/* Criteria */}
        <div className="space-y-3.5">
          {grade.criteria.map((c) => (
            <ReportMeter key={c.name} name={c.name} value={c.band} max={9} comment={c.comment} />
          ))}
        </div>

        {/* Summary */}
        {grade.summary && <ReportPanel>{grade.summary}</ReportPanel>}

        {/* Improvements */}
        {grade.improvements.length > 0 && (
          <ReportSection
            icon={<Lightbulb size={15} weight="duotone" className="text-[#237302]" />}
            heading="How to score higher"
          >
            <ReportBullets items={grade.improvements} />
          </ReportSection>
        )}

        {/* The join the report was missing.
            A criterion comment naming "repeated subject-verb agreement slips"
            used to end there: the reader was told what was wrong and left to
            find the lesson themselves. These are the lessons, addressed —
            `/grammar/<node>` opens the lesson on the reader's road.

            Validated and titled on the server (`lib/grade.ts`), which is what
            keeps the whole grammar node list out of this bundle: the panel
            draws pairs it is handed and knows nothing of the curriculum. */}
        {(() => {
          const tags = grade.grammarLinks ?? [];
          if (tags.length === 0) return null;
          return (
            <ReportSection
              icon={<Sparkle size={15} weight="duotone" className="text-[#237302]" />}
              heading={
                tags.length === 1
                  ? "Fix this"
                  : `Fix these ${tags.length === 2 ? "two" : "three"}`
              }
            >
              <div className="flex flex-wrap gap-1.5">
                {tags.map(({ id, title: nodeTitle }) => (
                  <Link
                    key={id}
                    href={`/grammar/${id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1.5 text-[12px] font-semibold text-foreground transition-colors hover:bg-[#ecf4e1]"
                  >
                    {nodeTitle}
                    <ArrowUpRight size={12} weight="bold" className="text-muted" />
                  </Link>
                ))}
              </div>
            </ReportSection>
          );
        })()}

        <ReportFootnote>
          {mock
            ? "Sample feedback — AI grading is switched off, so these numbers are placeholders. No examiner read this."
            : "AI estimate — directional, not an official IELTS result."}
        </ReportFootnote>
      </ReportCardBody>
    </ReportCard>
  );
}
