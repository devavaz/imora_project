/**
 * Daily AI-grade budgets. Free users get a small allowance; Pro gets more.
 * Env overrides: GRADE_FREE_DAILY, GRADE_PRO_DAILY.
 */

export function freeGradeDailyLimit(): number {
  const n = Number(process.env.GRADE_FREE_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 5;
}

export function proGradeDailyLimit(): number {
  const n = Number(process.env.GRADE_PRO_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 40;
}

export function gradeDailyLimit(isPro: boolean): number {
  return isPro ? proGradeDailyLimit() : freeGradeDailyLimit();
}

/** UTC calendar day key — stable for server quotas. */
export function gradeDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export type GradeUsageDoc = {
  day: string;
  count: number;
};

/**
 * Pure: given stored usage + limit, should we allow another call?
 * Does not increment.
 */
export function canGradeToday(
  usage: GradeUsageDoc | null | undefined,
  limit: number,
  today: string = gradeDayKey(),
): { allowed: boolean; used: number; remaining: number } {
  if (limit <= 0) return { allowed: false, used: 0, remaining: 0 };
  const used = usage && usage.day === today ? usage.count : 0;
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, remaining };
}

/** Pure: next usage doc after one successful billable grade. */
export function nextGradeUsage(
  usage: GradeUsageDoc | null | undefined,
  today: string = gradeDayKey(),
): GradeUsageDoc {
  if (usage && usage.day === today) {
    return { day: today, count: usage.count + 1 };
  }
  return { day: today, count: 1 };
}
