"use client";

import { Sparkle, Lightbulb, Warning, CircleNotch } from "@phosphor-icons/react";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";

// Landing-system tones: green is the accent for strong bands, amber/red only
// for genuinely weak scores. Rendered inside `.imora-landing`-scoped shells.
function bandTone(band: number) {
  if (band >= 6.5)
    return { text: "t-green", bar: "linear-gradient(90deg, #38d97f, #2ecc71)" };
  if (band >= 5)
    return { text: "text-amber-600", bar: "linear-gradient(90deg, #f5c451, #e8a13c)" };
  return { text: "text-[#d6453f]", bar: "linear-gradient(90deg, #ff8a8a, #ff6b6b)" };
}

export default function GradePanel({
  status,
  grade,
  error,
  title = "AI Examiner Report",
}: {
  status: GradeStatus;
  grade: GradeResult | null;
  error?: string | null;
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

        <p className="text-center text-[10px] t-faint">
          AI estimate — directional, not an official IELTS result.
        </p>
      </div>
    </div>
  );
}
