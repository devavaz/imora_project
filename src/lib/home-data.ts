/**
 * Server-only home dashboard payload.
 * Shared by GET /api/home and the /home RSC so first paint can ship data
 * without waiting for client Firebase auth + a follow-up fetch.
 */

import { db } from "@/lib/db";
import { resolveProfile, type SessionUserLike } from "@/lib/profile-server";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { backfillRecentSessions } from "@/lib/recent-sessions";
import { planStamp } from "@/lib/planner/stamp";
import { fetchPlanDay, type DayPlanRow } from "@/lib/planner/stamp.server";
import { uniqueTaskIds, type TaskMap } from "@/lib/planner/plan";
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
  /** `tasks` holds **today only** (`localDate`), never the whole plan — see
   *  `fetchPlanDay`. Nothing may seed the `["planner"]` cache from it: the
   *  planner page PUTs its copy back whole, and a one-day copy would erase
   *  the rest of the week. */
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

/**
 * The payload's `planner` from a `fetchPlanDay` row: today's tasks with ids
 * repaired and retired links dropped, the config, and the version stamp.
 * `row.tasks` is usually `{ [today]: list }` already; it is the whole map only
 * for a plan with repeated ids, which `uniqueTaskIds` must see whole before
 * today is cut out of it.
 */
export function homePlanner(row: DayPlanRow | null, today: string): HomePayload["planner"] {
  const repaired = uniqueTaskIds((row?.tasks ?? {}) as TaskMap) as Record<string, unknown>;
  return {
    tasks: scrubRetiredPlanTasks({ [today]: repaired[today] }),
    config: row?.config ?? null,
    // Baseline for the cross-device version check: the home payload is where
    // the web's Today's Route gets its plan, so it is where the client learns
    // which revision it is holding. Without it, the first focus check after a
    // long idle has nothing to compare against and silently does nothing.
    updatedAt: planStamp(
      row ? { updated_at: row.updated_at, generated_at: row.generated_at } : null,
    ),
  };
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

  // Two round trips, not three. Everything that does not need the profile's
  // timezone goes in the first; the day-keyed reads go in the second, keyed
  // off the timezone the stored profile already carries. `resolveProfile`
  // only changes that timezone when it provisions a brand-new profile, so the
  // re-read below is the rare path.
  const [profileDoc, recentDoc] = await Promise.all([
    profileRef.get(),
    recentRef.get(),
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

  // The plan is day-keyed too, so it rides in this second round trip: only
  // today's tasks are read, not the whole plan body (`fetchPlanDay`).
  const [profileData, weekHint, planHint] = await Promise.all([
    resolveProfile(user, profileDoc),
    readWeek(todayHint).catch((e) => {
      console.error("dailyActivity week read failed:", e);
      return new Map<string, Record<string, unknown>>();
    }),
    fetchPlanDay(uid, todayHint),
  ]);

  const tz = profileTimeZone(profileData);
  const today = localDateString(tz);
  const [week, planRow] =
    today === todayHint
      ? [weekHint, planHint]
      : await Promise.all([readWeek(today), fetchPlanDay(uid, today)]);

  const days = weekDays(today);
  const activityData = week.get(today) ?? {};
  const problemsSolved: number = Number(activityData.problemsSolved) || 0;
  const lessonsCompleted: number = Number(activityData.lessonsCompleted) || 0;
  const lessonSecondsByDay: Record<string, number> = {};
  for (const [day, data] of week) {
    lessonSecondsByDay[day] = Number(data.lessonSeconds) || 0;
  }

  const planner = homePlanner(planRow, today);

  let sessionDatas: SessionFingerprint[] = recentDoc.exists
    ? ((recentDoc.data()?.sessions as SessionFingerprint[]) ?? [])
    : [];
  if (!recentDoc.exists) sessionDatas = await backfillRecentSessions(uid);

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

  const { questionTypes, criteria } = computePracticeAccuracy(sessionDatas);
  const practiceAccuracy = { questionTypes, criteria };

  // Practice XP per local day. Not the weekly figure itself — that is the
  // `dailyActivity` counter (`lib/daily-xp.ts`), which also carries lesson and
  // streak-claim XP. This is the floor it reconciles against for days written
  // before that counter existed.
  const sessionXpByDay: Record<string, number> = {};
  let dailySeconds = 0;
  const secondsByDay: Record<string, number> = {};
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
      if (day === today) dailySeconds += secs;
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
