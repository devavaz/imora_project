/**
 * Server-only home dashboard payload.
 * Shared by GET /api/home and the /home RSC so first paint can ship data
 * without waiting for client Firebase auth + a follow-up fetch.
 */

import { db } from "@/lib/db";
import { resolveProfile, type SessionUserLike } from "@/lib/profile-server";
import {
  buildDailyChallenges,
  resolveChallengeProgress,
  type SessionLike,
} from "@/lib/challenges";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import {
  getDailyDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/counts";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  SKILLS_DOC,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { planStamp } from "@/lib/planner/stamp";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";
import {
  computePracticeAccuracy,
  computeSkillStats,
  type SkillKey,
  type SkillMeta,
  type SkillStats,
} from "@/lib/skill-stats";
import { addCalendarDays, localDateString, profileTimeZone } from "@/lib/local-day";
import { weeklyXp as sumWeeklyXp } from "@/lib/daily-xp";

export type HomePayload = {
  profile: Record<string, unknown>;
  activeCourse: Record<string, unknown> | null;
  dailyActivity: { problemsSolved: number; lessonsCompleted: number };
  challenges: ReturnType<typeof buildDailyChallenges>;
  challengeProgress: ReturnType<typeof resolveChallengeProgress>["progress"];
  skillBands: SkillStats["skillBands"];
  skillMeta: Record<SkillKey, SkillMeta>;
  overallBand: number | null;
  recentSessions: Array<{
    module: string | null;
    label: string;
    band: number | null;
    correct: number | null;
    total: number | null;
    completed_at: string | null;
  }>;
  practiceAccuracy: {
    questionTypes: ReturnType<typeof computePracticeAccuracy>["questionTypes"];
    criteria: ReturnType<typeof computePracticeAccuracy>["criteria"];
  };
  weeklyXp: number;
  dailyMinutes: number;
  dailyStudy: { date: string; label: string; minutes: number }[];
  timezone: string;
  localDate: string;
  planner: { tasks: Record<string, unknown>; config: unknown; updatedAt: string | null };
};

/** JSON-safe clone for RSC props (strips Firestore Timestamps etc.). */
export function toPlainHomePayload(payload: HomePayload): HomePayload {
  return JSON.parse(JSON.stringify(payload)) as HomePayload;
}

/** Drop planner tasks that deep-link to retired books (e.g. removed "101"). */
function scrubRetiredPlanTasks(
  tasks: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [day, list] of Object.entries(tasks ?? {})) {
    if (!Array.isArray(list)) continue;
    const kept = list.filter((t) => {
      const href =
        t && typeof t === "object" && "href" in t
          ? String((t as { href?: unknown }).href ?? "")
          : "";
      return !isUnavailablePlanTaskHref(href);
    });
    if (kept.length > 0) out[day] = kept;
  }
  return out;
}

/** The dashboard's week: seven local calendar days ending today. One
 *  definition — the `dailyActivity` read, the XP sum and the study graph all
 *  have to agree on which days those are. */
function weekDays(today: string): string[] {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) days.push(addCalendarDays(today, -i));
  return days;
}

/** In-process only. Per-user, 30s: coalesces the home RSC + `/api/home`
 *  double-fetch on one instance, and a refresh storm, without holding a
 *  dashboard that just recorded a session. Next.js Data Cache is the wrong
 *  layer — a write on this instance would still serve a stale copy from
 *  another. Call `invalidateHomePayload` after any write the dashboard reads. */
const HOME_TTL_MS = 30_000;
const HOME_MAX = 256;
const homeStore = new Map<string, { at: number; value: HomePayload }>();

export function invalidateHomePayload(uid: string): void {
  homeStore.delete(uid);
}

function pruneHomeStore(now: number): void {
  for (const [uid, hit] of homeStore) {
    if (now - hit.at >= HOME_TTL_MS) homeStore.delete(uid);
  }
  if (homeStore.size <= HOME_MAX) return;
  const extra = homeStore.size - HOME_MAX;
  let dropped = 0;
  for (const uid of homeStore.keys()) {
    homeStore.delete(uid);
    dropped += 1;
    if (dropped >= extra) break;
  }
}

export async function getHomePayload(user: SessionUserLike): Promise<HomePayload> {
  const now = Date.now();
  pruneHomeStore(now);
  const hit = homeStore.get(user.uid);
  if (hit && now - hit.at < HOME_TTL_MS) return hit.value;
  const value = await loadHomePayload(user);
  homeStore.set(user.uid, { at: Date.now(), value });
  return value;
}

async function loadHomePayload(user: SessionUserLike): Promise<HomePayload> {
  const uid = user.uid;

  const profileRef = db.collection("profiles").doc(uid);
  const recentRef = profileRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
  const skillsRef = profileRef.collection(AGGREGATES_COLLECTION).doc(SKILLS_DOC);

  // Two round trips, not three. Everything that does not need the profile's
  // timezone goes in the first; the day-keyed reads go in the second, keyed
  // off the timezone the stored profile already carries. `resolveProfile`
  // only changes that timezone when it provisions a brand-new profile, so the
  // re-read below is the rare path.
  const [profileDoc, recentDoc, dailyDrillCounts, listeningDrillCounts, planDoc] =
    await Promise.all([
      profileRef.get(),
      recentRef.get(),
      getDailyDrillTypeCounts(),
      getListeningDrillTypeCounts(),
      db.collection("study_plans").doc(uid).get(),
    ]);

  const rawProfile = profileDoc.exists ? profileDoc.data() : null;
  const tzHint = profileTimeZone(rawProfile);
  const todayHint = localDateString(tzHint);

  // The week of dailyActivity rows: today's row for the counters, the rest for
  // lesson study time (lessons are credited with their declared `minutes`, so
  // "Studied · 7 days" counts them beside practice time). Rows are keyed by
  // the local day, so this is one primary-key lookup rather than a scan of
  // the user's whole activity history for a `date` field.
  const readWeek = async (today: string) => {
    const snap = await profileRef
      .collection("dailyActivity")
      .where("__name__", "in", weekDays(today))
      .get();
    const byDay = new Map<string, Record<string, unknown>>();
    for (const d of snap.docs) byDay.set(d.id, d.data() ?? {});
    return byDay;
  };

  const [profileData, weekHint] = await Promise.all([
    resolveProfile(user, profileDoc),
    readWeek(todayHint).catch((e) => {
      console.error("dailyActivity week read failed:", e);
      return new Map<string, Record<string, unknown>>();
    }),
  ]);

  const tz = profileTimeZone(profileData);
  const today = localDateString(tz);
  const week = today === todayHint ? weekHint : await readWeek(today);

  // "Opened the app today" — the one activity signal nothing else records:
  // `last_active_date` moves only on practice and `lastLoginDate` only on a
  // streak claim. The daily coach note reads it to skip students who have
  // drifted away (`isRecentlyActive`). One write per student per day.
  if (profileData.last_seen_date !== today) {
    profileData.last_seen_date = today;
    profileRef
      .set({ last_seen_date: today }, { merge: true })
      .catch((e) => console.error("last_seen_date stamp failed:", e));
  }

  const days = weekDays(today);
  const activityData = week.get(today) ?? {};
  const problemsSolved: number = Number(activityData.problemsSolved) || 0;
  const lessonsCompleted: number = Number(activityData.lessonsCompleted) || 0;
  const lessonSecondsByDay: Record<string, number> = {};
  for (const [day, data] of week) {
    lessonSecondsByDay[day] = Number(data.lessonSeconds) || 0;
  }

  const planData = planDoc.exists
    ? (planDoc.data() as { tasks?: Record<string, unknown>; config?: unknown })
    : null;
  const planner = {
    tasks: scrubRetiredPlanTasks((planData?.tasks ?? {}) as Record<string, unknown>),
    config: planData?.config ?? null,
    // Baseline for the cross-device version check: the home payload is where
    // the web's Today's Route gets its plan, so it is where the client learns
    // which revision it is holding. Without it, the first focus check after a
    // long idle has nothing to compare against and silently does nothing.
    updatedAt: planStamp(planData as Record<string, unknown> | null),
  };

  let sessionDatas: SessionFingerprint[] = recentDoc.exists
    ? ((recentDoc.data()?.sessions as SessionFingerprint[]) ?? [])
    : [];
  if (!recentDoc.exists) {
    const snap = await db
      .collection("practice_sessions")
      .where("user_id", "==", uid)
      .orderBy("completed_at", "desc")
      .limit(RECENT_SESSIONS_LIMIT)
      .get();
    sessionDatas = snap.docs.map((d) => toFingerprint(d.data()));
    recentRef
      .set({ sessions: sessionDatas, updatedAt: new Date().toISOString() })
      .catch((e) => console.error("recent-sessions backfill failed:", e));
    skillsRef
      .set(computeSkillStats(sessionDatas))
      .catch((e) => console.error("skills backfill failed:", e));
  }

  const readingTypes = DRILL_TYPES.map((t) => t.type).filter(
    (t) => (dailyDrillCounts[t] ?? 0) > 0,
  );
  const listeningTypes = LISTENING_DRILL_TYPES.map((t) => t.type).filter(
    (t) => (listeningDrillCounts[t] ?? 0) > 0,
  );

  // Always null: the dashboard never draws this, and the lookup hit a dead
  // `lessons/` tree (`lib/courses.ts`) plus a Neon collection nothing writes.
  // Keep the field so the wire shape does not drift under cached clients.
  const activeCourse: Record<string, unknown> | null = null;

  // Computed live from the recent fingerprints; the stored skills aggregate
  // is a write-side mirror for other readers and is not read here.
  const liveSkillStats: SkillStats = computeSkillStats(sessionDatas);
  const skillBands = liveSkillStats.skillBands;
  const skillMeta = liveSkillStats.skillMeta;
  const overallBand = liveSkillStats.overallBand;
  const weakestSkill = liveSkillStats.weakestSkill;

  const { questionTypes, criteria, weakestType } = computePracticeAccuracy(sessionDatas);
  const practiceAccuracy = { questionTypes, criteria };

  const todaysChallenges = buildDailyChallenges(
    today,
    { readingTypes, listeningTypes },
    { weakestSkill, weakestType },
  );

  // Practice XP per local day. Not the weekly figure itself — that is the
  // `dailyActivity` counter (`lib/daily-xp.ts`), which also carries lesson and
  // streak-claim XP. This is the floor it reconciles against for days written
  // before that counter existed.
  const sessionXpByDay: Record<string, number> = {};
  let dailySeconds = 0;
  const secondsByDay: Record<string, number> = {};
  const todaysSessions: SessionLike[] = [];
  const recentSessions: HomePayload["recentSessions"] = [];

  for (const s of sessionDatas) {
    const mod: string | null = s.module ?? s.mode ?? null;
    const completedDate =
      typeof s.completed_at === "string" ? new Date(s.completed_at) : null;
    const ts =
      completedDate && !Number.isNaN(completedDate.getTime()) ? completedDate.getTime() : 0;
    const secs = typeof s.time_spent_seconds === "number" ? s.time_spent_seconds : 0;
    if (completedDate && ts > 0) {
      const day = localDateString(tz, completedDate);
      secondsByDay[day] = (secondsByDay[day] ?? 0) + secs;
      if (typeof s.xp_earned === "number" && s.xp_earned > 0) {
        sessionXpByDay[day] = (sessionXpByDay[day] ?? 0) + s.xp_earned;
      }
      if (day === today) {
        dailySeconds += secs;
        todaysSessions.push(s as SessionLike);
      }
    }
    if (recentSessions.length < 6) {
      recentSessions.push({
        module: mod,
        label: s.topic ?? mod ?? "Practice",
        band: typeof s.band_estimate === "number" ? s.band_estimate : null,
        correct: typeof s.correct_count === "number" ? s.correct_count : null,
        total: typeof s.total_questions === "number" ? s.total_questions : null,
        completed_at: s.completed_at ?? null,
      });
    }
  }
  const weeklyXp = sumWeeklyXp(days, week, sessionXpByDay);
  const dailyMinutes = Math.round((dailySeconds + (lessonSecondsByDay[today] ?? 0)) / 60);

  const { remaining: challenges, progress: challengeProgress } = resolveChallengeProgress(
    todaysChallenges,
    todaysSessions,
  );

  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dailyStudy = days.map((key) => ({
    date: key,
    label: DOW[new Date(`${key}T00:00:00Z`).getUTCDay()],
    minutes: Math.round(((secondsByDay[key] ?? 0) + (lessonSecondsByDay[key] ?? 0)) / 60),
  }));

  return {
    profile: profileData,
    activeCourse,
    dailyActivity: { problemsSolved, lessonsCompleted },
    challenges,
    challengeProgress,
    skillBands,
    skillMeta: skillMeta as Record<SkillKey, SkillMeta>,
    overallBand,
    recentSessions,
    practiceAccuracy,
    weeklyXp,
    dailyMinutes,
    dailyStudy,
    timezone: tz,
    localDate: today,
    planner,
  };
}
