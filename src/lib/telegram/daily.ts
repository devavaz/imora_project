// Shared "send this user their plan for today" logic. Used by:
//   • the daily cron  (/api/telegram/daily) — the morning push
//   • the bot webhook (/api/bot/telegram)   — the on-demand /today reply

import { DateTime } from "luxon";
import { db } from "@/lib/db";
import { sendTelegramMessage } from "@/lib/telegram-server";
import { formatDailyPlanMessage } from "@/lib/planner/format-telegram";
import type { TaskMap } from "@/lib/planner/plan";

export const DEFAULT_TZ = "Asia/Tashkent";
/** Default daily send hour (local) when the user has not picked one. */
export const DEFAULT_HOUR = 8;

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/$/, "");

export interface SendResult {
  sent: boolean;
  reason?: "not-linked" | "no-tasks" | "send-failed";
}

/**
 * Format and send the user's study-plan tasks for their local today.
 */
export async function sendTodaysPlan(
  uid: string,
  {
    force = false,
    profile: knownProfile,
  }: {
    force?: boolean;
    /**
     * The profile document, when the caller already holds it. The hourly cron
     * pages through profiles to decide who is due, so re-reading each due one
     * here doubled its Neon reads per send.
     */
    profile?: Record<string, unknown>;
  } = {},
): Promise<SendResult> {
  const [planSnap, profileSnap] = await Promise.all([
    db.collection("study_plans").doc(uid).get(),
    knownProfile ? null : db.collection("profiles").doc(uid).get(),
  ]);

  const profile = (knownProfile ?? profileSnap?.data() ?? {}) as Record<string, unknown>;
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

  const examDate =
    typeof profile.satTestDate === "string" && profile.satTestDate
      ? profile.satTestDate
      : null;
  const daysToExam = examDate
    ? Math.round(
        DateTime.fromISO(examDate, { zone: tz })
          .startOf("day")
          .diff(now.startOf("day"), "days").days,
      )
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
      "🌤️ No tasks for today — open the app to build your study plan.",
      { keyboard: [[{ text: "📚 Open Imora", url: `${APP_URL}/home` }]] },
    );
    return { sent: ok, reason: ok ? undefined : "send-failed" };
  }

  const ok = await sendTelegramMessage(chatId, msg, {
    parseMode: "HTML",
    keyboard: [[{ text: "📚 Open Imora home", url: `${APP_URL}/home` }]],
  });
  return { sent: ok, reason: ok ? undefined : "send-failed" };
}
