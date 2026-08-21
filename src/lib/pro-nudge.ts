/**
 * What the top shell bar shows a Pro user in the same slot as the sale.
 *
 * Priority: renew soon → exam countdown → set / update exam date.
 * Pure so the banner and tests share one order.
 */

import { calendarDayDiff, DEFAULT_TZ, localDateString } from "@/lib/local-day";

export type ProNudgeKind = "renew" | "exam" | "set-exam";

export type ProNudgeProfile = {
  satTestDate?: unknown;
  proExpiresAt?: unknown;
};

export type ProNudge = {
  id: string;
  kind: ProNudgeKind;
  label: string;
  emphasis?: string;
  /** When set, the bar ticks this countdown (renewals). */
  msLeft?: number;
  cta: string;
  href: string;
};

/** Show the renew strip once Pro has this long left. */
export const PRO_RENEW_WINDOW_MS = 14 * 86_400_000;

function examYmd(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const ymd = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : null;
}

export function pickProNudge(
  profile: ProNudgeProfile | null | undefined,
  now: number,
): ProNudge | null {
  if (!profile || now <= 0) return null;

  const expiresAt =
    typeof profile.proExpiresAt === "string" ? Date.parse(profile.proExpiresAt) : NaN;
  if (Number.isFinite(expiresAt)) {
    const left = expiresAt - now;
    if (left > 0 && left <= PRO_RENEW_WINDOW_MS) {
      return {
        id: `renew-${new Date(expiresAt).toISOString().slice(0, 10)}`,
        kind: "renew",
        label: "Pro ends in",
        msLeft: left,
        cta: "Renew",
        href: "/pricing",
      };
    }
  }

  const exam = examYmd(profile.satTestDate);
  const today = localDateString(DEFAULT_TZ, new Date(now));
  if (exam) {
    const days = calendarDayDiff(today, exam);
    if (days != null && days > 0) {
      return {
        id: `exam-${exam}`,
        kind: "exam",
        label: "IELTS in",
        emphasis: days === 1 ? "1 day" : `${days} days`,
        cta: "Open plan",
        href: "/planner",
      };
    }
    if (days === 0) {
      return {
        id: `exam-today-${exam}`,
        kind: "exam",
        label: "Exam day",
        emphasis: "you've got this",
        cta: "Today",
        href: "/home",
      };
    }
    return {
      id: `exam-past-${exam}`,
      kind: "set-exam",
      label: "Update your exam date",
      emphasis: "the last one has passed",
      cta: "Set date",
      href: "/profile",
    };
  }

  return {
    id: "set-exam",
    kind: "set-exam",
    label: "Set your exam date",
    emphasis: "we'll plan backward from it",
    cta: "Set date",
    href: "/profile",
  };
}
