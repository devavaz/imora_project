"use client";

import { Sparkle, Lightbulb, Warning, CircleNotch, ArrowUpRight } from "@phosphor-icons/react";
import Link from "next/link";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";
import { ProPaywall } from "@/components/ProPaywall";

// Landing-system tones: green is the accent for strong bands, amber/red only
// for genuinely weak scores. Rendered inside `.imora-landing`-scoped shells.
function bandTone(band: number) {
  if (band >= 6.5)
    return { text: "t-green", bar: "linear-gradient(90deg, #8fce07, #6db802)" };
  if (band >= 5)
    return { text: "text-amber-600", bar: "linear-gradient(90deg, #f5c451, #e8a13c)" };
  return { text: "text-[#d6453f]", bar: "linear-gradient(90deg, #ff8a8a, #ff6b6b)" };
}

export default function GradePanel({
  status,
  grade,
  error,
  proOnly = false,
  title = "AI Examiner Report",
}: {
  status: GradeStatus;
  grade: GradeResult | null;
  error?: string | null;
  /** The refusal was the free tier meeting a Pro feature, not a failure. */
  proOnly?: boolean;
  title?: string;
}) {
  if (status === "loading") {
    return (
      <div className="surface flex flex-col items-center justify-center gap-3 p-8 text-center">
        <CircleNotch size={28} className="animate-spin text-[var(--green)]" weight="bold" />
        <p className="text-sm font-bold t-ink">Grading your response…</p>
        <p className="text-xs t-faint">
          An AI examiner is scoring against the IELTS band descriptors.
        </p>
      </div>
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

    const notConfigured = (error || "").includes("not configured");
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-5">
        <Warning size={20} weight="duotone" className="mt-0.5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-bold t-ink">
            {notConfigured ? "AI grading isn't set up yet" : "Couldn't grade this response"}
          </p>
          <p className="mt-1 text-xs t-faint">
            {notConfigured
              ? "AI marking is temporarily unavailable. Your response was still saved — try again shortly."
              : error || "Please try again in a moment."}
          </p>
        </div>
      </div>
    );
  }

  if (status !== "done" || !grade) return null;

  const tone = bandTone(grade.band);

  return (
    <div className="surface overflow-hidden">
      {/* Header — overall band */}
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <Sparkle size={16} weight="duotone" className="text-[var(--green)]" />
          <span className="text-sm font-bold t-ink">{title}</span>
        </div>
        <div className="flex items-baseline gap-2 rounded-lg bg-tint px-3 py-1.5">
          <span className="eyebrow text-[9px]">Band</span>
          <span className={`display nums text-2xl leading-none ${tone.text}`}>
            {grade.band.toFixed(1)}
          </span>
        </div>
      </div>

      <div className="space-y-5 p-5">
        {/* Length — counted, not estimated. Under-length is the one band-capping
            fault a candidate can fix with certainty before the next attempt, so
            it is stated as a number rather than left inside a comment. */}
        {typeof grade.wordCount === "number" && typeof grade.wordMinimum === "number" && (
          <div
            className={`flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-[12px] ${
              grade.wordCount < grade.wordMinimum
                ? "border border-amber-200/70 bg-amber-50/70"
                : "bg-paper-2"
            }`}
          >
            <span className="font-bold t-ink">
              {grade.wordCount} {grade.wordCount === 1 ? "word" : "words"}
            </span>
            <span className="t-faint">
              {grade.wordCount < grade.wordMinimum
                ? `Under the ${grade.wordMinimum}-word minimum — this caps your first criterion.`
                : `Minimum ${grade.wordMinimum} met`}
            </span>
          </div>
        )}

        {/* Criteria */}
        <div className="space-y-3.5">
          {grade.criteria.map((c) => {
            const t = bandTone(c.band);
            return (
              <div key={c.name}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold t-ink">{c.name}</span>
                  <span className={`nums text-xs font-bold ${t.text}`}>{c.band.toFixed(1)}</span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${(c.band / 9) * 100}%`, background: t.bar }}
                  />
                </div>
                {c.comment && (
                  <p className="mt-1.5 text-[11px] leading-relaxed t-faint">{c.comment}</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Summary */}
        {grade.summary && (
          <p className="rounded-lg bg-paper-2 p-3.5 text-[13px] leading-relaxed t-soft">
            {grade.summary}
          </p>
        )}

        {/* Improvements */}
        {grade.improvements.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-1.5">
              <Lightbulb size={15} weight="duotone" className="text-[var(--green-deep)]" />
              <span className="text-xs font-bold t-ink">How to score higher</span>
            </div>
            <ul className="space-y-1.5">
              {grade.improvements.map((tip, i) => (
                <li key={i} className="flex gap-2 text-[13px] leading-relaxed t-soft">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--green)]" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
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
            <div>
              <div className="mb-2 flex items-center gap-1.5">
                <Sparkle size={15} weight="duotone" className="text-[var(--green-deep)]" />
                <span className="text-xs font-bold t-ink">
                  {tags.length === 1 ? "Fix this" : `Fix these ${tags.length === 2 ? "two" : "three"}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map(({ id, title }) => (
                  <Link
                    key={id}
                    href={`/grammar/${id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-paper-2 px-2.5 py-1.5 text-[12px] font-semibold t-ink transition-colors hover:bg-[var(--green-soft)]"
                  >
                    {title}
                    <ArrowUpRight size={12} weight="bold" className="t-faint" />
                  </Link>
                ))}
              </div>
            </div>
          );
        })()}

        <p className="text-center text-[10px] t-faint">
          AI estimate — directional, not an official IELTS result.
        </p>
      </div>
    </div>
  );
}
