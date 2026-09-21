// Shared "send this user their plan for today" logic. Used by:
//   • the daily cron  (/api/telegram/daily) — the morning push
//   • the bot webhook (/api/bot/telegram)   — the on-demand /today reply

import { DateTime } from "luxon";
import { db } from "@/lib/db";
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
} from "@/data/drills/counts";
import type { QuestionType } from "@/data/cambridge/types";
import type { SkillKey } from "@/lib/skill-stats";
import { AGGREGATES_COLLECTION, SKILLS_DOC } from "@/lib/aggregates";
import { getOrCreateCoachNote, isRecentlyActive } from "@/lib/ai/coach";

export const DEFAULT_TZ = "Asia/Tashkent";
/** Default daily send hour (local) when the user has not picked one. */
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

const SKILL_KEYS = new Set<string>(["listening", "reading", "writing", "speaking"]);

/**
 * The skills aggregate is the write-side mirror of `computeSkillStats` (see
 * session-write), so `weakestSkill` is already on the document. It used to be
 * fed back through `computeSkillStats`, which takes the *session list* — the
 * object has no `.filter`, so every reminder threw here, swallowed it, and
 * went out unpersonalised after paying for the read.
 */
async function loadPersonalization(uid: string): Promise<ChallengePersonalization> {
  try {
    const snap = await db
      .collection("profiles")
      .doc(uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(SKILLS_DOC)
      .get();
    if (!snap.exists) return {};
    const weakest = snap.data().weakestSkill;
    return {
      weakestSkill:
        typeof weakest === "string" && SKILL_KEYS.has(weakest) ? (weakest as SkillKey) : null,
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
  const [planSnap, profileSnap, pools, personalization] = await Promise.all([
    db.collection("study_plans").doc(uid).get(),
    knownProfile ? null : db.collection("profiles").doc(uid).get(),
    loadChallengePools(),
    loadPersonalization(uid),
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

  // Today's coach note, for students who have opened the app or practised in
  // the last few days (`COACH_ACTIVE_DAYS`). Anyone further away would be a
  // paid note that nobody reads. Written here on the first ask of the day,
  // read back by /home afterwards; a slow or failed model call only means the
  // message goes without it.
  const coach = isRecentlyActive(profile, key)
    ? await getOrCreateCoachNote(uid, { profile, timeoutMs: 8_000 }).catch((e) => {
        console.warn("[telegram/daily] coach note skipped:", e instanceof Error ? e.message : e);
        return null;
      })
    : null;

  const msg = formatDailyPlanMessage(tasks, {
    name: (profile.displayName as string) || undefined,
    dateLabel: now.toFormat("cccc, d LLL"),
    daysToExam,
    targetBand: typeof profile.targetBand === "number" ? profile.targetBand : null,
    pathHeadline,
    challenges,
    coach: coach
      ? { text: coach.text, href: coach.focus?.href, hrefLabel: coach.focus?.hrefLabel }
      : null,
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
