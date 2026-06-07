"use client";

import { Sparkle, Lightbulb, Warning, CircleNotch } from "@phosphor-icons/react";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";

function bandTone(band: number) {
  if (band >= 7.5) return { text: "text-emerald-600", bar: "bg-emerald-500", soft: "bg-emerald-500/10" };
  if (band >= 6) return { text: "text-blue-600", bar: "bg-blue-500", soft: "bg-blue-500/10" };
  if (band >= 5) return { text: "text-amber-600", bar: "bg-amber-500", soft: "bg-amber-500/10" };
  return { text: "text-coral", bar: "bg-coral", soft: "bg-coral/10" };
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
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
        <CircleNotch size={28} className="animate-spin text-primary" weight="bold" />
        <p className="text-sm font-semibold text-foreground">Grading your response…</p>
        <p className="text-xs text-muted-foreground">An AI examiner is scoring against the IELTS band descriptors.</p>
      </div>
    );
  }

  if (status === "error") {
    const notConfigured = (error || "").includes("not configured");
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-5">
        <Warning size={20} weight="duotone" className="mt-0.5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-semibold text-foreground">
            {notConfigured ? "AI grading isn't set up yet" : "Couldn't grade this response"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {notConfigured
              ? "Add a GEMINI_API_KEY to enable AI band scoring. Your response was still saved."
              : error || "Please try again in a moment."}
          </p>
        </div>
      </div>
    );
  }

  if (status !== "done" || !grade) return null;

  const tone = bandTone(grade.band);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      {/* Header — overall band */}
      <div className="flex items-center justify-between gap-4 border-b border-border/50 p-5">
        <div className="flex items-center gap-2">
          <Sparkle size={16} weight="duotone" className="text-primary" />
          <span className="text-sm font-bold text-foreground">{title}</span>
        </div>
        <div className={`flex items-center gap-2 rounded-xl px-3 py-1.5 ${tone.soft}`}>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Band</span>
          <span className={`text-2xl font-black tabular-nums ${tone.text}`}>{grade.band.toFixed(1)}</span>
        </div>
      </div>

      <div className="space-y-5 p-5">
        {/* Criteria */}
        <div className="space-y-3">
          {grade.criteria.map((c) => {
            const t = bandTone(c.band);
            return (
              <div key={c.name}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">{c.name}</span>
                  <span className={`font-mono text-xs font-bold ${t.text}`}>{c.band.toFixed(1)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div className={`h-full rounded-full ${t.bar} transition-all duration-700`} style={{ width: `${(c.band / 9) * 100}%` }} />
                </div>
                {c.comment && <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{c.comment}</p>}
              </div>
            );
          })}
        </div>

        {/* Summary */}
        {grade.summary && (
          <p className="rounded-xl bg-secondary/40 p-3 text-[13px] leading-relaxed text-foreground/85">{grade.summary}</p>
        )}

        {/* Improvements */}
        {grade.improvements.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-1.5">
              <Lightbulb size={15} weight="duotone" className="text-amber-500" />
              <span className="text-xs font-bold text-foreground">How to score higher</span>
            </div>
            <ul className="space-y-1.5">
              {grade.improvements.map((tip, i) => (
                <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-center text-[10px] text-muted-foreground/60">
          AI estimate — directional, not an official IELTS result.
        </p>
      </div>
    </div>
  );
}
