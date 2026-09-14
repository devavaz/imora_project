"use client";

import { useMemo, useState } from "react";
import { DateTime } from "luxon";
import { CalendarBlank, Sparkle, Target, Warning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { INTENSITY_LABELS, PHASE_LABELS, planPreview, type PlanConfig, type Phase } from "@/lib/planner/plan";

export interface PlanSetupValues {
  intensity: PlanConfig["intensity"];
  includeWeekends: boolean;
  /** "" clears the exam date. Undefined when unchanged. */
  examDate?: string;
  targetBand?: number;
}

const BAND_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9];

/** Phase hues, in the order a plan runs through them. */
const PHASE_DOT: Record<Phase, string> = {
  diagnose: "bg-sky-400",
  build: "bg-primary",
  peak: "bg-coral",
  taper: "bg-amber-400",
};
const PHASES: Phase[] = ["diagnose", "build", "peak", "taper"];
const WEEKDAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Where the plan is configured — a dialog, not a fourth view.
 *
 * It sits on one screen with a live preview because every control here is
 * abstract until you can see what it buys: "intense" is a word, +7 study days
 * and 100 tasks against a 34-day horizon is a decision. The preview is drawn
 * by `planPreview`, the same pure horizon rule `generatePlan` schedules by, so
 * the dots the reader agrees to are the days they get.
 */
export function PlanSetupModal({
  onClose,
  onBuild,
  building,
  hasPlan,
  totalTasks,
  doneTotal,
  overallCurrent,
  targetBand,
  examDate,
  dailyMinutes,
  intensity: initialIntensity,
  includeWeekends: initialWeekends,
}: {
  onClose: () => void;
  onBuild: (v: PlanSetupValues) => void;
  building: boolean;
  hasPlan: boolean;
  totalTasks: number;
  doneTotal: number;
  overallCurrent: number | null;
  targetBand: number | null;
  examDate: string | null;
  dailyMinutes?: number;
  intensity: PlanConfig["intensity"];
  includeWeekends: boolean;
}) {
  const [intensity, setIntensity] = useState(initialIntensity);
  const [includeWeekends, setIncludeWeekends] = useState(initialWeekends);
  const [date, setDate] = useState(examDate ?? "");
  const [band, setBand] = useState<number | null>(targetBand);

  const today = useMemo(() => DateTime.now().toISODate() as string, []);
  const preview = useMemo(
    () => planPreview({
      startDate: today,
      examDate: date || null,
      includeWeekends,
      intensity,
      dailyMinutes,
    }),
    [today, date, includeWeekends, intensity, dailyMinutes],
  );

  const daysToExam = date
    ? Math.max(0, Math.round(DateTime.fromISO(date).startOf("day").diff(DateTime.fromISO(today), "days").days))
    : null;
  // The horizon is clamped to 8 weeks, so a distant exam gets a path that
  // stops well short of it. Say so here rather than let the dot grid imply
  // the plan reaches the date.
  const leadIn = preview.days.length > 0 ? preview.days[0].weekday - 1 : 0;
  const capped = daysToExam != null && daysToExam > 8 * 7;
  const endLabel = preview.endDate ? DateTime.fromISO(preview.endDate).toFormat("MMM d") : null;

  const submit = () => {
    onBuild({
      intensity,
      includeWeekends,
      ...(date !== (examDate ?? "") ? { examDate: date } : {}),
      ...(band != null && band !== targetBand ? { targetBand: band } : {}),
    });
  };

  return (
    <Modal
      size="lg"
      onClose={onClose}
      icon={<Target size={18} weight="duotone" className="text-primary" />}
      title={hasPlan ? "Rebuild your path" : "Build your path"}
      subtitle="Drills and Cambridge practice, weighted to your gaps"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {hasPlan ? (
              <span className="inline-flex items-center gap-1.5">
                <Warning size={13} weight="fill" className="shrink-0 text-amber-500" />
                Replaces your current {totalTasks} tasks
                {doneTotal > 0 ? `, including ${doneTotal} ticked off` : ""}.
              </span>
            ) : (
              "You can drag any task to another day afterwards."
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={submit}
              disabled={building}
              className="btn-solid btn-solid-sm inline-flex cursor-pointer items-center gap-2 px-4 text-sm font-bold"
            >
              <Sparkle size={15} weight="fill" />
              {building ? "Building…" : hasPlan ? "Rebuild plan" : "Build plan"}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-0 md:grid-cols-[1fr_20rem]">
        {/* ── Controls ── */}
        <div className="flex flex-col gap-5 p-5">
          <Field label="Exam date" hint="Sets how long the path runs — 1 to 8 weeks.">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative inline-flex min-w-0 flex-1 items-center">
                <CalendarBlank size={15} className="pointer-events-none absolute left-3 text-muted-foreground" />
                <input
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full cursor-pointer rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-sm text-foreground outline-none transition-colors focus:border-primary"
                />
              </label>
              {date && (
                <button
                  onClick={() => setDate("")}
                  className="cursor-pointer rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                >
                  No date
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {daysToExam == null
                ? "No date set — planning a rolling 4 weeks."
                : daysToExam === 0
                  ? "Exam today. The path tapers immediately."
                  : capped
                    ? `${daysToExam} days away — a path runs 8 weeks at most, so rebuild it nearer the date.`
                    : `${daysToExam} day${daysToExam === 1 ? "" : "s"} away.`}
            </p>
          </Field>

          <Field label="Target band" hint="What the plan aims at, and what your gaps are measured against.">
            <div className="flex flex-wrap gap-1.5">
              {BAND_OPTIONS.map((b) => (
                <button
                  key={b}
                  onClick={() => setBand(b)}
                  aria-pressed={band === b}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold tabular-nums transition-colors",
                    band === b
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:bg-surface hover:text-foreground",
                  )}
                >
                  {b.toFixed(1)}
                </button>
              ))}
            </div>
            {overallCurrent != null && band != null && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                You are at <span className="tabular-nums text-foreground">{overallCurrent.toFixed(1)}</span> — a{" "}
                <span className="tabular-nums text-foreground">{Math.max(0, band - overallCurrent).toFixed(1)}</span> band climb.
              </p>
            )}
          </Field>

          <Field label="Intensity">
            <Segmented
              options={(["light", "standard", "intense"] as const).map((v) => ({
                value: v,
                label: INTENSITY_LABELS[v].label,
                sub: INTENSITY_LABELS[v].sub,
              }))}
              value={intensity}
              onChange={setIntensity}
            />
          </Field>

          <Field label="Study days">
            <Segmented
              options={[
                { value: false, label: "Weekdays", sub: "Mon–Fri" },
                { value: true, label: "+ Weekends", sub: "All 7 days" },
              ]}
              value={includeWeekends}
              onChange={setIncludeWeekends}
            />
          </Field>
        </div>

        {/* ── Live preview ── */}
        <aside className="flex flex-col gap-4 border-t border-border bg-surface/60 p-5 md:border-l md:border-t-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">This builds</p>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <Stat n={preview.weeks} unit={preview.weeks === 1 ? "week" : "weeks"} />
              <Stat n={preview.studyDays} unit="days" />
              <Stat n={preview.dailyMinutes} unit="min/day" />
            </div>
          </div>

          {/* The horizon itself — one dot a day, coloured by the phase that
              day falls in. Rest days stay hollow, so the weekday/weekend
              choice is visible rather than described. */}
          <div>
            <div className="mb-1.5 grid grid-cols-7 gap-1">
              {WEEKDAY_INITIALS.map((d, i) => (
                <span key={i} className="text-center text-[9px] font-medium text-muted-foreground/70">{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {/* A plan starts today, not on a Monday, so the first row is
                  offset into the week — otherwise the column the reader reads
                  as Saturday is a Wednesday. */}
              {Array.from({ length: leadIn }, (_, i) => <span key={`lead-${i}`} />)}
              {preview.days.map((d) => (
                <span
                  key={d.key}
                  title={`${DateTime.fromISO(d.key).toFormat("ccc d LLL")}${d.phase ? ` · ${PHASE_LABELS[d.phase]}` : " · rest"}`}
                  className={cn(
                    "aspect-square rounded-[3px] transition-colors",
                    d.phase ? PHASE_DOT[d.phase] : "border border-dashed border-border",
                  )}
                />
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
              {PHASES.map((p) => (
                <span key={p} className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span className={cn("h-1.5 w-1.5 rounded-full", PHASE_DOT[p])} />
                  {PHASE_LABELS[p]}
                </span>
              ))}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Starts today{endLabel ? <>, runs to <span className="text-foreground">{endLabel}</span></> : null} ·
            about <span className="font-semibold tabular-nums text-foreground">{preview.totalTasks}</span> tasks,{" "}
            {preview.tasksPerDay} a day.
          </p>
        </aside>
      </div>
    </Modal>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold tracking-tight text-foreground">{label}</p>
      {hint && <p className="mb-2 mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className={hint ? "" : "mt-2"}>{children}</div>
    </div>
  );
}

function Stat({ n, unit }: { n: number; unit: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-2 py-2.5">
      <p className="text-lg font-semibold leading-none tabular-nums text-foreground">{n}</p>
      <p className="mt-1 text-[10px] text-muted-foreground">{unit}</p>
    </div>
  );
}

function Segmented<T extends string | boolean>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; sub?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-border p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "flex-1 cursor-pointer rounded-md px-2 py-1.5 text-center transition-all",
            value === o.value
              ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.04]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="block text-xs font-semibold">{o.label}</span>
          {o.sub && <span className="block text-[10px] text-muted-foreground">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}
