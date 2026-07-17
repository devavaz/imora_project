/**
 * Daily AI tutor chat budgets. Free users get a small allowance; Pro gets more.
 * Env overrides: AI_FREE_DAILY, AI_PRO_DAILY.
 *
 * Pure helpers mirror grade-quota so both surfaces share the same day-key math.
 */

import {
  canGradeToday,
  gradeDayKey,
  nextGradeUsage,
  type GradeUsageDoc,
} from "@/lib/grade-quota";

export type AiUsageDoc = GradeUsageDoc;

export function freeAiDailyLimit(): number {
  const n = Number(process.env.AI_FREE_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 20;
}

export function proAiDailyLimit(): number {
  const n = Number(process.env.AI_PRO_DAILY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 200;
}

export function aiDailyLimit(isPro: boolean): number {
  return isPro ? proAiDailyLimit() : freeAiDailyLimit();
}

export const aiDayKey = gradeDayKey;
export const canAiToday = canGradeToday;
export const nextAiUsage = nextGradeUsage;
