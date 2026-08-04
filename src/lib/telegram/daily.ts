// Shared "send this user their plan for today" logic. Used by:
//   • the daily cron  (/api/telegram/daily) — the morning push
//   • the bot webhook (/api/bot/telegram)   — the on-demand /today reply

import { DateTime } from "luxon";
import { adminDb } from "@/lib/firebase/admin";
import { sendTelegramMessage } from "@/lib/telegram-server";
import { formatDailyPlanMessage } from "@/lib/planner/format-telegram";
import type { TaskMap } from "@/lib/planner/plan";
import {
  buildDailyChallenges,
  type ChallengePools,
  type ChallengePersonalization,
} from "@/lib/challenges";
import {
  getDailyDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import type { QuestionType } from "@/data/cambridge/types";
import type { SkillKey } from "@/lib/skill-stats";
import { AGGREGATES_COLLECTION, SKILLS_DOC } from "@/lib/aggregates";
import { computeSkillStats } from "@/lib/skill-stats";

export const DEFAULT_TZ = "Asia/Tashkent";
/** Fixed daily send hour (local). Per-user send-time selection was removed. */
export const DEFAULT_HOUR = 8;

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/$/, "");

export interface SendResult {
  sent: boolean;
  reason?: "not-linked" | "no-tasks" | "send-failed";
}

/** Build challenge content pools from live drill library counts (cached in prod). */
async function loadChallengePools(): Promise<ChallengePools> {
  const [daily, listening] = await Promise.all([
    getDailyDrillTypeCounts(),
    getListeningDrillTypeCounts(),
  ]);

  const readingTypes = (Object.entries(daily) as [QuestionType, number][])
    .filter(([, n]) => n > 0)
    .map(([t]) => t);
  const listeningTypes = (Object.entries(listening) as [QuestionType, number][])
    .filter(([, n]) => n > 0)
    .map(([t]) => t);

  return { readingTypes, listeningTypes };
}

async function loadPersonalization(uid: string): Promise<ChallengePersonalization> {
  try {
    const snap = await adminDb
      .collection("profiles")
      .doc(uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(SKILLS_DOC)
      .get();
    if (!snap.exists) return {};
    const stats = computeSkillStats(snap.data() as never);
    return {
      weakestSkill: (stats.weakestSkill as SkillKey | null) ?? null,
    };
  } catch {
    return {};
  }
}

/**
 * Format and send the user's study-plan tasks + daily challenges for their local today.
 */
export async function sendTodaysPlan(
  uid: string,
  { force = false }: { force?: boolean } = {},
): Promise<SendResult> {
  const [planSnap, profileSnap, pools, personalization] = await Promise.all([
    adminDb.collection("study_plans").doc(uid).get(),
    adminDb.collection("profiles").doc(uid).get(),
    loadChallengePools(),
    loadPersonalization(uid),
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

  const challengeItems = buildDailyChallenges(key, pools, personalization);
  const challenges = challengeItems.map((c) => ({
    title: c.title,
    href: c.href,
    desc: c.desc,
    category: c.category,
  }));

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
    challenges,
  });

  if (!msg) {
    if (!force) return { sent: false, reason: "no-tasks" };
    const ok = await sendTelegramMessage(
      chatId,
      "🌤️ No tasks or challenges for today — open the app to build your study plan.",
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
