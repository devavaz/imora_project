/**
 * AI-grade budgets (writing + speaking, separate counters).
 *
 * Two reset cadences by tier:
 *  - Free: **0** — AI grading is Pro-only (env GRADE_FREE_MONTHLY to re-open it;
 *    production also needs GRADE_FREE_UNTIL — see `freeGradeMonthlyLimit`).
 *  - Pro:  6 per module per **day** (env GRADE_PRO_DAILY).
 *
 * Free used to get 50 per module per month, which no real candidate ever
 * exhausted (a student writes 8-15 essays a month), so the paywall never
 * arrived and the Gemini spend bought no conversion. The monthly machinery is
 * kept intact rather than deleted: `GRADE_FREE_MONTHLY` re-opens a free
 * allowance without a deploy, and existing `writingMonth`/`speakingMonth`
 * counters stay readable.
 *
 * The daily helpers below are still used by the chat budget (ai-quota) and the
 * Pro grade path; the monthly/period-aware helpers layer on top for the free tier.
 */

export type GradeModule = "writing" | "speaking";
export type GradePeriod = "day" | "month";

/** @deprecated free tier is now billed monthly — kept for env back-compat. */
export function freeGradeDailyLimit(): number {
  const n = Number(process.env.GRADE_FREE_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function proGradeDailyLimit(): number {
  const n = Number(process.env.GRADE_PRO_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 6;
}

export function gradeDailyLimit(isPro: boolean): number {
  return isPro ? proGradeDailyLimit() : freeGradeDailyLimit();
}

/**
 * Free monthly cap per module (writing + speaking counted separately).
 * Zero by default — AI grading is a Pro feature. Set `GRADE_FREE_MONTHLY` to
 * run a free allowance (e.g. a promo) without shipping code.
 *
 * In production the allowance also needs `GRADE_FREE_UNTIL` (YYYY-MM-DD, the
 * last day it runs), and stops by itself after that day. `.env.local` carries
 * `GRADE_FREE_MONTHLY=100` so grading can be tried locally without Pro; the
 * Vercel env is imported from a file, and one pasted from the wrong source
 * would otherwise hand every free account 100 Gemini grades a month, silently.
 * A promo has an end date; a leaked dev value does not, so the date is the
 * difference between the two. Preview and local builds are not gated.
 */
export function freeGradeMonthlyLimit(now: Date = new Date()): number {
  const n = Number(process.env.GRADE_FREE_MONTHLY);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (process.env.VERCEL_ENV === "production") {
    const until = process.env.GRADE_FREE_UNTIL ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || gradeDayKey(now) > until) return 0;
  }
  return Math.floor(n);
}

/** Which reset cadence applies to a tier: Pro = daily, Free = monthly. */
export function gradePeriodForTier(isPro: boolean): GradePeriod {
  return isPro ? "day" : "month";
}

/** Per-module cap for a tier in its period: Pro 6/day, Free 0 (Pro-only). */
export function gradeTierLimit(isPro: boolean): number {
  return isPro ? proGradeDailyLimit() : freeGradeMonthlyLimit();
}

/** UTC calendar day key — stable for server quotas. */
export function gradeDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** UTC calendar month key (YYYY-MM). */
export function gradeMonthKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/** Period key for a tier's cadence. */
export function gradePeriodKey(period: GradePeriod, now: Date = new Date()): string {
  return period === "day" ? gradeDayKey(now) : gradeMonthKey(now);
}

/**
 * Firestore shape for grade_usage/{uid}.
 * - `writing` / `speaking`: per-module counts for the current day
 * - `count`: legacy total (writing+speaking when both fields exist; otherwise
 *   pre-split total). Kept for older readers and admin tools.
 */
export type GradeUsageDoc = {
  day: string;
  count: number;
  writing?: number;
  speaking?: number;
  // Monthly counters (free tier) — a separate cadence from the daily fields
  // above, so both can coexist in one doc when a user switches tiers.
  month?: string;
  writingMonth?: number;
  speakingMonth?: number;
  monthCount?: number;
};

/** Count for one module on a given day. Legacy docs (only `count`) attribute all usage to writing. */
export function gradeModuleUsed(
  usage: GradeUsageDoc | null | undefined,
  module: GradeModule,
  today: string = gradeDayKey(),
): number {
  if (!usage || usage.day !== today) return 0;
  if (module === "writing") {
    if (typeof usage.writing === "number") return usage.writing;
    // Pre-split docs only had a total — treat as writing so we don't under-bill.
    return typeof usage.count === "number" ? usage.count : 0;
  }
  return typeof usage.speaking === "number" ? usage.speaking : 0;
}

/**
 * Pure: given stored usage + limit, should we allow another call for this module?
 * Does not increment.
 */
export function canGradeToday(
  usage: GradeUsageDoc | null | undefined,
  limit: number,
  today: string = gradeDayKey(),
  module: GradeModule = "writing",
): { allowed: boolean; used: number; remaining: number } {
  if (limit <= 0) return { allowed: false, used: 0, remaining: 0 };
  const used = gradeModuleUsed(usage, module, today);
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, remaining };
}

/** Pure: next usage doc after one successful billable grade for a module. */
export function nextGradeUsage(
  usage: GradeUsageDoc | null | undefined,
  today: string = gradeDayKey(),
  module: GradeModule = "writing",
): GradeUsageDoc {
  const sameDay = !!(usage && usage.day === today);
  const writing = sameDay ? gradeModuleUsed(usage, "writing", today) : 0;
  const speaking = sameDay ? gradeModuleUsed(usage, "speaking", today) : 0;
  const nextWriting = module === "writing" ? writing + 1 : writing;
  const nextSpeaking = module === "speaking" ? speaking + 1 : speaking;
  return {
    day: today,
    writing: nextWriting,
    speaking: nextSpeaking,
    count: nextWriting + nextSpeaking,
  };
}

// ── Monthly counters (free tier) ────────────────────────────────────────────

/** Count for one module in the given month. Zero when the doc is from a past month. */
export function gradeModuleUsedMonth(
  usage: GradeUsageDoc | null | undefined,
  module: GradeModule,
  thisMonth: string = gradeMonthKey(),
): number {
  if (!usage || usage.month !== thisMonth) return 0;
  const v = module === "writing" ? usage.writingMonth : usage.speakingMonth;
  return typeof v === "number" ? v : 0;
}

// ── Period-aware wrappers (pick day/month by tier) ──────────────────────────

/** Module usage in whichever period applies (day for Pro, month for Free). */
export function gradeModuleUsedIn(
  usage: GradeUsageDoc | null | undefined,
  module: GradeModule,
  period: GradePeriod,
  key: string,
): number {
  return period === "day"
    ? gradeModuleUsed(usage, module, key)
    : gradeModuleUsedMonth(usage, module, key);
}

/** Pure: can this module grade proceed within its period? Does not increment. */
export function canGradeInPeriod(
  usage: GradeUsageDoc | null | undefined,
  limit: number,
  period: GradePeriod,
  key: string,
  module: GradeModule = "writing",
): { allowed: boolean; used: number; remaining: number } {
  if (limit <= 0) return { allowed: false, used: 0, remaining: 0 };
  const used = gradeModuleUsedIn(usage, module, period, key);
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, remaining };
}

/**
 * Pure: partial usage doc after one billable grade, for the period's counters
 * only. Written with `{ merge: true }` so the other cadence's fields survive.
 */
export function nextGradeUsageIn(
  usage: GradeUsageDoc | null | undefined,
  period: GradePeriod,
  key: string,
  module: GradeModule = "writing",
): Partial<GradeUsageDoc> {
  if (period === "day") return nextGradeUsage(usage, key, module);
  const sameMonth = !!(usage && usage.month === key);
  const writing = sameMonth ? gradeModuleUsedMonth(usage, "writing", key) : 0;
  const speaking = sameMonth ? gradeModuleUsedMonth(usage, "speaking", key) : 0;
  const nextWriting = module === "writing" ? writing + 1 : writing;
  const nextSpeaking = module === "speaking" ? speaking + 1 : speaking;
  return {
    month: key,
    writingMonth: nextWriting,
    speakingMonth: nextSpeaking,
    monthCount: nextWriting + nextSpeaking,
  };
}
