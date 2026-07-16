// Shared "send this user their plan for today" logic. Used by:
//   • the daily cron  (/api/telegram/daily) — the morning push
//   • the bot webhook (/api/bot/telegram)   — the on-demand /today reply
// Keeping it in one place means both paths format and deep-link identically.

import { DateTime } from "luxon";
import { adminDb } from "@/lib/firebase/admin";
import { sendTelegramMessage } from "@/lib/telegram-server";
import { formatDailyPlanMessage } from "@/lib/planner/format-telegram";
import type { TaskMap } from "@/lib/planner/plan";

// Get9's users are overwhelmingly in Uzbekistan; fall back there when a user
// linked before we captured their browser timezone.
export const DEFAULT_TZ = "Asia/Tashkent";
export const DEFAULT_HOUR = 7; // 7am local

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://get9.uz").replace(/\/$/, "");

export interface SendResult {
  sent: boolean;
  reason?: "not-linked" | "no-tasks" | "send-failed";
}

/**
 * Format and send the user's tasks for *their* local today.
 *
 * `force` (used by /today) sends a friendly rest-day note when nothing is
 * scheduled; the cron passes force=false so quiet days stay quiet.
 */
export async function sendTodaysPlan(
  uid: string,
  { force = false }: { force?: boolean } = {},
): Promise<SendResult> {
  const [planSnap, profileSnap] = await Promise.all([
    adminDb.collection("study_plans").doc(uid).get(),
    adminDb.collection("profiles").doc(uid).get(),
  ]);

  const profile = (profileSnap.data() ?? {}) as Record<string, unknown>;
  const chatId = profile.telegramChatId as string | number | undefined;
  if (!chatId) return { sent: false, reason: "not-linked" };

  const tz = (profile.telegramTimezone as string) || DEFAULT_TZ;
  const now = DateTime.now().setZone(tz);
  const key = now.toISODate() as string;

  const planData = (planSnap.data() ?? {}) as {
    tasks?: TaskMap;
    path?: { headline?: string };
  };
  const tasks = (planData.tasks ?? {})[key] ?? [];
  const pathHeadline =
    typeof planData.path?.headline === "string" ? planData.path.headline : null;

  const examDate = typeof profile.satTestDate === "string" && profile.satTestDate ? profile.satTestDate : null;
  const daysToExam = examDate
    ? Math.round(DateTime.fromISO(examDate, { zone: tz }).startOf("day").diff(now.startOf("day"), "days").days)
    : null;

  const msg = formatDailyPlanMessage(tasks, {
    name: (profile.displayName as string) || undefined,
    dateLabel: now.toFormat("cccc, d LLL"),
    daysToExam,
    targetBand: typeof profile.targetBand === "number" ? profile.targetBand : null,
    pathHeadline,
  });

  if (!msg) {
    if (!force) return { sent: false, reason: "no-tasks" };
    const ok = await sendTelegramMessage(
      chatId,
      "🌤️ No tasks scheduled for today — enjoy the rest, or open the app to add one.",
      { keyboard: [[{ text: "📚 Open Get9", url: `${APP_URL}/home` }]] },
    );
    return { sent: ok, reason: ok ? undefined : "send-failed" };
  }

  const ok = await sendTelegramMessage(chatId, msg, {
    parseMode: "HTML",
    keyboard: [[{ text: "📚 Open study plan", url: `${APP_URL}/home` }]],
  });
  return { sent: ok, reason: ok ? undefined : "send-failed" };
}
