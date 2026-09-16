"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { track } from "@/lib/analytics/client";
import {
  Target,
  Gauge,
  CalendarBlank,
  Books,
  Lightning,
  Sparkle,
  ArrowRight,
  ArrowLeft,
  Check,
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
} from "@phosphor-icons/react";

// ── First-run onboarding: a 5-question welcome that personalises the learner's
//    study plan. Target band, current level, exam date, focus skills, and study
//    commitment. Defaults are pre-selected so a user can breeze through.
//    Skip writes those defaults (never empty goals) and still builds a plan. ──

export type FocusSkill = "reading" | "listening" | "writing" | "speaking";

/**
 * A previous official IELTS sitting, as it appears on the Test Report Form.
 *
 * This is the one place the app holds four *per-skill* numbers it did not
 * measure, and it is worth being clear about why they are allowed: they are
 * an examiner's, not a guess. `currentBand` below is derived from them, so
 * everything downstream keeps reading one field.
 */
export interface LastTest {
  listening: number;
  reading: number;
  writing: number;
  speaking: number;
  /** "YYYY-MM" — month precision. Nobody remembers the day. */
  takenOn: string;
}

export interface OnboardingValues {
  targetBand: number;
  currentBand: number;
  satTestDate: string; // "YYYY-MM-DD" or "" when not set
  focusSkills: FocusSkill[];
  weeklyXpGoal: number;
  dailyMinGoal: number;
  /** Null unless they said they have sat the exam *and* filled all four. */
  lastTest: LastTest | null;
}

const BAND_OPTIONS = [6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0];
// Current level uses a numeric anchor; "Below 5.0" → 4.5, "7.0+" → 7.0.
const LEVEL_OPTIONS = [
  { label: "Below 5.0", value: 4.5 },
  { label: "5.0", value: 5.0 },
  { label: "5.5", value: 5.5 },
  { label: "6.0", value: 6.0 },
  { label: "6.5", value: 6.5 },
  { label: "7.0+", value: 7.0 },
];
const SKILL_OPTIONS: { value: FocusSkill; label: string; icon: typeof BookOpen }[] = [
  { value: "reading", label: "Reading", icon: BookOpen },
  { value: "listening", label: "Listening", icon: Headphones },
  { value: "writing", label: "Writing", icon: PencilLine },
  { value: "speaking", label: "Speaking", icon: Microphone },
];
const XP_OPTIONS = [
  { label: "Casual", value: 300, hint: "a few sessions" },
  { label: "Steady", value: 500, hint: "most days" },
  { label: "Intense", value: 800, hint: "daily grind" },
];
const MIN_OPTIONS = [15, 30, 45, 60];

/**
 * Exact half-bands for a reported score. Deliberately NOT `LEVEL_OPTIONS`:
 * its "Below 5.0" and "7.0+" buckets are anchors for someone guessing, and a
 * Test Report Form carries a precise number. Offering a bucket here would
 * throw away the accuracy that made asking worthwhile.
 */
const SECTION_BANDS = [4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0];

/** The order the four sections appear on the Test Report Form. */
const SECTIONS: { key: FocusSkill; label: string }[] = [
  { key: "listening", label: "Listening" },
  { key: "reading", label: "Reading" },
  { key: "writing", label: "Writing" },
  { key: "speaking", label: "Speaking" },
];

/** Current month as "YYYY-MM" — the ceiling for `takenOn`. */
function thisMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

/**
 * The IELTS overall rule: mean of the four, rounded to the nearest half band.
 * `.25` goes up to the next half and `.75` up to the next whole, which is
 * what `Math.round` already does with half-away-from-zero — 6.25 → 6.5 and
 * 6.75 → 7.0 need no special case. Same half-step normalisation the profile
 * route applies to `currentBand`.
 */
function overallOf(t: LastTest): number {
  return Math.round(((t.listening + t.reading + t.writing + t.speaking) / 4) * 2) / 2;
}

function prettyMonth(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return "";
  const d = new Date(`${ym}-01T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function isoInMonths(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function prettyDate(iso: string): string {
  if (!iso) return "Not sure yet";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "Not sure yet";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function levelLabel(value: number): string {
  return LEVEL_OPTIONS.find((o) => o.value === value)?.label ?? value.toFixed(1);
}

export default function OnboardingModal({
  firstName,
  initial,
  onComplete,
  onSkip,
}: {
  firstName?: string;
  initial?: Partial<OnboardingValues>;
  /** Persist the collected values, generate a plan, mark onboarded. */
  onComplete: (values: OnboardingValues) => Promise<void> | void;
  /** Same persist path using the current selections (visible defaults). */
  onSkip: (values: OnboardingValues) => Promise<void> | void;
}) {
  const [step, setStep] = useState(0); // 0..4 questions, 5 = summary
  const [saving, setSaving] = useState(false);
  const [band, setBand] = useState<number>(initial?.targetBand ?? 7.0);
  const [level, setLevel] = useState<number>(initial?.currentBand ?? 6.0);
  const [date, setDate] = useState<string>(initial?.satTestDate ?? "");
  const [skills, setSkills] = useState<FocusSkill[]>(initial?.focusSkills ?? []);
  const [xp, setXp] = useState<number>(initial?.weeklyXpGoal ?? 500);
  const [mins, setMins] = useState<number>(initial?.dailyMinGoal ?? 30);
  // Defaults to "no", which keeps the modal's breeze-through promise intact:
  // the mandatory gate below only ever bites someone who actively said yes.
  const [takenBefore, setTakenBefore] = useState<boolean>(initial?.lastTest != null);
  const [lastBands, setLastBands] = useState<Partial<Record<FocusSkill, number>>>(() =>
    initial?.lastTest
      ? {
          listening: initial.lastTest.listening,
          reading: initial.lastTest.reading,
          writing: initial.lastTest.writing,
          speaking: initial.lastTest.speaking,
        }
      : {},
  );
  const [takenOn, setTakenOn] = useState<string>(initial?.lastTest?.takenOn ?? "");

  const TOTAL = 5; // question steps
  const isSummary = step === TOTAL;

  /**
   * All four sections and a month. Anything less is not a score.
   *
   * Memoised because `values()` closes over it and the keydown effect closes
   * over that: a fresh object each render would re-bind the window listener
   * on every keystroke in the month field.
   */
  const lastTest = useMemo<LastTest | null>(
    () =>
      lastBands.listening != null &&
      lastBands.reading != null &&
      lastBands.writing != null &&
      lastBands.speaking != null &&
      /^\d{4}-\d{2}$/.test(takenOn)
        ? {
            listening: lastBands.listening,
            reading: lastBands.reading,
            writing: lastBands.writing,
            speaking: lastBands.speaking,
            takenOn,
          }
        : null,
    [lastBands, takenOn],
  );

  /**
   * The one mandatory field set in the flow — and only on the branch that
   * claims to have the numbers. A partial score set is worse than none: it
   * cannot be drawn honestly, so it must not be reachable.
   */
  const canContinue = step !== 1 || !takenBefore || lastTest != null;

  const next = useCallback(() => setStep((s) => Math.min(s + 1, TOTAL)), []);
  const back = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

  const toggleSkill = useCallback((s: FocusSkill) => {
    setSkills((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }, []);

  const values = useCallback((): OnboardingValues => {
    // Included only on the "yes" branch *and* only when complete — one rule
    // for Skip and Finish alike, so no exit path can persist a half record.
    const reported = takenBefore ? lastTest : null;
    return {
      targetBand: band,
      // Derived when a real sitting is on file, so every downstream reader —
      // the planner, the home headline, `skillGaps` — keeps reading one
      // field and simply gets a better number in it.
      currentBand: reported ? overallOf(reported) : level,
      satTestDate: date,
      focusSkills: skills,
      weeklyXpGoal: xp,
      dailyMinGoal: mins,
      lastTest: reported,
    };
  }, [band, level, date, skills, xp, mins, takenBefore, lastTest]);

  /**
   * The step between `signed_up` and any activation, and the one the funnel
   * could not see: a reader who signs up and never leaves this modal is
   * indistinguishable from one who signed up and bounced off the home page.
   *
   * Sent on **both** exits, separated by `exit`, rather than only on Finish.
   * Skip writes a profile and lands the reader in the app exactly as Finish
   * does, so counting only Finish would print a drop-off that is not one —
   * and the interesting question here is the ratio between the two, which
   * needs both in the same denominator. `step` says how far a skipper got,
   * which is what says whether the flow is too long or the first question is
   * the wrong one.
   */
  const trackExit = useCallback(
    (exit: "finish" | "skip", v: OnboardingValues) => {
      track("onboarding_completed", {
        exit,
        step,
        target_band: v.targetBand,
        focus_skills: v.focusSkills.length,
        taken_before: takenBefore,
        has_test_date: Boolean(v.satTestDate),
      });
    },
    [step, takenBefore],
  );

  const finish = useCallback(async () => {
    setSaving(true);
    try {
      const v = values();
      await onComplete(v);
      trackExit("finish", v);
    } finally {
      setSaving(false);
    }
  }, [onComplete, values, trackExit]);

  const skip = useCallback(async () => {
    setSaving(true);
    try {
      const v = values();
      await onSkip(v);
      trackExit("skip", v);
    } finally {
      setSaving(false);
    }
  }, [onSkip, values, trackExit]);

  // Enter advances; the summary's Enter finishes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      if (isSummary) {
        void finish();
        return;
      }
      // Gated too, not only the button: this handler called `next()`
      // unconditionally, so Enter walked straight through the gate the
      // disabled Continue button was holding.
      if (!canContinue) return;
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isSummary, next, finish, canContinue]);

  const greeting = firstName ? `Welcome, ${firstName}` : "Welcome to Imora";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-foreground/40 backdrop-blur-[3px] animate-[fadeIn_0.2s_ease-out]" />

      <div
        className="relative z-10 w-full max-w-[460px] animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.14)]">
          {/* Progress rail */}
          <div className="flex gap-1.5 px-7 pt-6">
            {Array.from({ length: TOTAL }).map((_, i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-border/60">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
                  style={{ width: i < step ? "100%" : i === step ? "55%" : "0%" }}
                />
              </div>
            ))}
          </div>

          <div className="px-7 pb-7 pt-5">
            {/* ── Step 0: Target band ── */}
            {step === 0 && (
              <Step
                icon={<Target size={22} weight="duotone" className="text-primary" />}
                eyebrow={greeting}
                title="What band are you aiming for?"
                subtitle="We'll size today's route and every later plan around this goal."
              >
                <div className="flex flex-wrap gap-2">
                  {BAND_OPTIONS.map((b) => (
                    <button
                      key={b}
                      onClick={() => setBand(b)}
                      className={`min-w-[3.4rem] rounded-lg border-[1.5px] px-3 py-2.5 text-sm font-black tabular-nums transition-all ${
                        band === b
                          ? "border-primary bg-primary/10 text-primary shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                          : "border-border bg-white text-foreground hover:border-primary/40"
                      }`}
                    >
                      {b.toFixed(1)}
                    </button>
                  ))}
                </div>
              </Step>
            )}

            {/* ── Step 1: Where you are now ──
                A fork, not one question. A first-timer does not know their
                Listening level and would put the same number in four boxes —
                four guesses drawn as four confident bars. A retaker has a
                Test Report Form, which is better evidence than this app can
                produce from a handful of drills. So ask who they are first,
                then ask them only what they can answer. */}
            {step === 1 && (
              <Step
                icon={<Gauge size={22} weight="duotone" className="text-primary" />}
                eyebrow={`Step 2 of ${TOTAL}`}
                title="Where are you now?"
                subtitle="This sets the gap we plan against — and which skill gets pushed first."
              >
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "First time", v: false },
                    { label: "I've taken IELTS", v: true },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      onClick={() => setTakenBefore(opt.v)}
                      aria-pressed={takenBefore === opt.v}
                      className={`rounded-lg border-[1.5px] px-3.5 py-2 text-[13px] font-bold transition-all ${
                        takenBefore === opt.v
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-white text-foreground hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {!takenBefore ? (
                  <div className="mt-4">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted">
                      Your honest current level
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {LEVEL_OPTIONS.map((opt) => (
                        <button
                          key={opt.label}
                          onClick={() => setLevel(opt.value)}
                          className={`min-w-[4rem] rounded-lg border-[1.5px] px-3 py-2.5 text-sm font-black tabular-nums transition-all ${
                            level === opt.value
                              ? "border-primary bg-primary/10 text-primary shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                              : "border-border bg-white text-foreground hover:border-primary/40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted">
                      Your last Test Report Form
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {SECTIONS.map((sec) => (
                        <label key={sec.key} className="flex flex-col gap-1">
                          <span className="text-[11px] font-bold text-muted">{sec.label}</span>
                          <select
                            value={lastBands[sec.key] ?? ""}
                            onChange={(e) =>
                              setLastBands((prev) => ({
                                ...prev,
                                [sec.key]: e.target.value === "" ? undefined : Number(e.target.value),
                              }))
                            }
                            className="w-full rounded-lg border-[1.5px] border-border bg-white px-2.5 py-2 text-sm font-black tabular-nums text-foreground transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                          >
                            <option value="">—</option>
                            {SECTION_BANDS.map((b) => (
                              <option key={b} value={b}>
                                {b.toFixed(1)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2.5">
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted">
                        When did you sit it?
                      </label>
                      <input
                        type="month"
                        value={takenOn}
                        max={thisMonth()}
                        onChange={(e) => setTakenOn(e.target.value)}
                        className="w-full rounded-lg border-[1.5px] border-border bg-white px-3.5 py-2.5 text-sm font-semibold text-foreground transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                      />
                    </div>
                    {/* Stated before they reach the gate, not after they hit
                        it — a disabled button with no reason beside it reads
                        as a broken page. */}
                    {lastTest == null && (
                      <p className="mt-2.5 text-xs font-medium text-muted">
                        Enter all four scores and the month to continue — or choose “First time”.
                      </p>
                    )}
                  </div>
                )}
              </Step>
            )}

            {/* ── Step 2: Exam date ── */}
            {step === 2 && (
              <Step
                icon={<CalendarBlank size={22} weight="duotone" className="text-primary" />}
                eyebrow={`Step 3 of ${TOTAL}`}
                title="When's your exam?"
                subtitle="Drives your countdown and how hard your route pushes. No date? Skip it."
              >
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "In 1 month", v: isoInMonths(1) },
                    { label: "In 3 months", v: isoInMonths(3) },
                    { label: "In 6 months", v: isoInMonths(6) },
                    { label: "Not sure yet", v: "" },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      onClick={() => setDate(opt.v)}
                      className={`rounded-lg border-[1.5px] px-3.5 py-2 text-[13px] font-bold transition-all ${
                        date === opt.v
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-white text-foreground hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3">
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted">
                    Or pick a date
                  </label>
                  <input
                    type="date"
                    value={date}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border-[1.5px] border-border bg-white px-3.5 py-2.5 text-sm font-semibold text-foreground transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              </Step>
            )}

            {/* ── Step 3: Focus skills (multi-select) ── */}
            {step === 3 && (
              <Step
                icon={<Books size={22} weight="duotone" className="text-primary" />}
                eyebrow={`Step 4 of ${TOTAL}`}
                title="Which skills need the most work?"
                subtitle="Pick any that feel weakest — we'll prioritise practice here. Choose as many as you like."
              >
                <div className="grid grid-cols-2 gap-2">
                  {SKILL_OPTIONS.map((opt) => {
                    const active = skills.includes(opt.value);
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        onClick={() => toggleSkill(opt.value)}
                        className={`flex items-center gap-2.5 rounded-lg border-[1.5px] px-3.5 py-3 text-left transition-all ${
                          active
                            ? "border-primary bg-primary/10 shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                            : "border-border bg-white hover:border-primary/40"
                        }`}
                      >
                        <Icon size={18} weight="duotone" className={active ? "text-primary" : "text-muted"} />
                        <span className={`text-sm font-bold ${active ? "text-primary" : "text-foreground"}`}>
                          {opt.label}
                        </span>
                        {active && <Check size={15} weight="bold" className="ml-auto text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </Step>
            )}

            {/* ── Step 4: Study commitment (minutes + intensity) ── */}
            {step === 4 && (
              <Step
                icon={<Lightning size={22} weight="duotone" className="text-primary" />}
                eyebrow={`Step 5 of ${TOTAL}`}
                title="How much will you study?"
                subtitle="Sets your daily target and weekly XP goal. Change it anytime."
              >
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Daily target</p>
                <div className="grid grid-cols-4 gap-2">
                  {MIN_OPTIONS.map((m) => (
                    <button
                      key={m}
                      onClick={() => setMins(m)}
                      className={`rounded-lg border-[1.5px] px-2 py-3 text-center transition-all ${
                        mins === m
                          ? "border-primary bg-primary/10 text-primary shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                          : "border-border bg-white text-foreground hover:border-primary/40"
                      }`}
                    >
                      <span className="block text-[17px] font-black tabular-nums">{m}</span>
                      <span className="block text-[10px] font-medium text-muted">min</span>
                    </button>
                  ))}
                </div>
                <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-wider text-muted">Weekly intensity</p>
                <div className="grid grid-cols-3 gap-2">
                  {XP_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setXp(opt.value)}
                      className={`rounded-lg border-[1.5px] px-2 py-3 text-center transition-all ${
                        xp === opt.value
                          ? "border-primary bg-primary/10 shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                          : "border-border bg-white hover:border-primary/40"
                      }`}
                    >
                      <span className={`block text-sm font-black ${xp === opt.value ? "text-primary" : "text-foreground"}`}>
                        {opt.label}
                      </span>
                      <span className="mt-0.5 block text-[13px] font-black tabular-nums text-foreground">{opt.value}</span>
                      <span className="block text-[10px] font-medium text-muted">XP / week</span>
                    </button>
                  ))}
                </div>
              </Step>
            )}

            {/* ── Summary ── */}
            {isSummary && (
              <Step
                icon={<Sparkle size={22} weight="fill" className="text-primary" />}
                eyebrow="You're all set"
                title="Your plan, locked in"
                subtitle="We'll put today's first task on your home route. Tweak these anytime in your profile."
              >
                <div className="divide-y divide-border/60 rounded-lg border border-border bg-surface/40">
                  <SummaryRow icon={<Target size={16} weight="duotone" className="text-primary" />} label="Target band" value={`Band ${band.toFixed(1)}`} />
                  <SummaryRow
                    icon={<Gauge size={16} weight="duotone" className="text-primary" />}
                    label={takenBefore && lastTest ? "Last test" : "Current level"}
                    value={
                      takenBefore && lastTest
                        ? `Band ${overallOf(lastTest).toFixed(1)} · ${prettyMonth(lastTest.takenOn)}`
                        : levelLabel(level)
                    }
                  />
                  <SummaryRow icon={<CalendarBlank size={16} weight="duotone" className="text-primary" />} label="Exam date" value={prettyDate(date)} />
                  <SummaryRow
                    icon={<Books size={16} weight="duotone" className="text-primary" />}
                    label="Focus skills"
                    value={skills.length ? skills.map((s) => s[0].toUpperCase() + s.slice(1)).join(", ") : "All-round"}
                  />
                  <SummaryRow icon={<Lightning size={16} weight="duotone" className="text-primary" />} label="Study goal" value={`${mins} min · ${xp} XP/wk`} />
                </div>
                {(takenBefore && lastTest ? overallOf(lastTest) : level) > band && (
                  <p className="mt-3 text-xs font-medium text-amber-700">
                    Current level is above your target. You can still continue — or go back and raise the goal.
                  </p>
                )}
              </Step>
            )}

            {/* Footer controls */}
            <div className="mt-7 flex items-center justify-between gap-3">
              {step > 0 ? (
                <div className="flex items-center gap-1">
                  <button
                    onClick={back}
                    disabled={saving}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-bold text-muted transition-colors hover:text-foreground disabled:opacity-50"
                  >
                    <ArrowLeft size={15} weight="bold" />
                    Back
                  </button>
                  {!isSummary && (
                    <button
                      onClick={() => void skip()}
                      disabled={saving}
                      className="rounded-lg px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-50"
                    >
                      Skip
                    </button>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => void skip()}
                  disabled={saving}
                  className="rounded-lg px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-50"
                >
                  Use defaults
                </button>
              )}

              {isSummary ? (
                <button
                  onClick={() => void finish()}
                  disabled={saving}
                  className="btn-solid flex items-center gap-2 px-6 text-sm font-bold"
                >
                  {saving ? "Building your plan…" : "Start learning"}
                  {!saving && <Check size={16} weight="bold" />}
                </button>
              ) : (
                <button
                  onClick={next}
                  disabled={!canContinue}
                  className="btn-solid flex items-center gap-2 px-6 text-sm font-bold"
                >
                  Continue
                  <ArrowRight size={16} weight="bold" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step({
  icon,
  eyebrow,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div key={title} className="animate-[onb-step-in_0.28s_ease-out]">
      <div className="flex h-11 w-11 items-center justify-center text-primary">{icon}</div>
      <p className="mt-3.5 text-[11px] font-black uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
      <h2 id="onboarding-title" className="mt-1 text-xl font-black tracking-tight text-foreground">{title}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{subtitle}</p>
      {/* Reserve height so the card doesn't visibly collapse/jump between
          steps with different option counts. */}
      <div className="mt-5 min-h-[148px]">{children}</div>
    </div>
  );
}

function SummaryRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="flex items-center gap-2.5 text-[13px] font-semibold text-muted">
        {icon}
        {label}
      </span>
      <span className="text-[13px] font-black text-foreground">{value}</span>
    </div>
  );
}
