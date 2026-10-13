/**
 * Shared atomic practice-session write used by POST /api/sessions and
 * POST /api/exams/submit. Keeps XP, daily activity, and home aggregates consistent.
 */
import { createHash } from "crypto";
import { db, FieldValue } from "@/lib/db";
import { txGetAll, txGetOrCreate, type DocRef } from "@/lib/db/store";
import {
  AGGREGATES_COLLECTION,
  COMPLETED_DRILLS_DOC,
  COMPLETED_TESTS_DOC,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  SKILLS_DOC,
  TEST_COMPLETION_MODULES,
  prependCapped,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { computeSkillStats } from "@/lib/skill-stats";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { computeStreakAdvance, STREAK_MIN_PROBLEMS, type StreakData } from "@/lib/streak";
import { applyRankedXp, scoreRef } from "@/lib/leaderboard/record";
import { currentSeason, SEASON_TZ } from "@/lib/leaderboard/season";
import { DEFAULT_TIER } from "@/lib/leaderboard/leagues";
import {
  computeSessionXp,
  maxTotalFor,
  RETAKE_XP_FACTOR,
} from "@/lib/session-xp";
import { invalidateHomePayload } from "@/lib/home-data";
import { dayXpIncrement } from "@/lib/daily-xp";
import { autoCompletePlanTasks } from "@/lib/planner/auto-complete.server";

export {
  maxTotalFor,
};

const DEDUPE_WINDOW_MS = 3 * 60_000;
/** Soft cap on completed_drills ids retained in the aggregate doc. */
const MAX_COMPLETED_DRILL_IDS = 500;
/** Max JSON size for optional session details (answers/essay snippets). */
const MAX_DETAILS_BYTES = 24_000;

function dedupeDocId(uid: string, key: string): string {
  return createHash("sha256").update(`${uid}\0${key}`).digest("hex").slice(0, 40);
}

function sanitizeDetails(details: unknown): Record<string, unknown> | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  try {
    const json = JSON.stringify(details);
    if (json.length > MAX_DETAILS_BYTES) {
      return { _truncated: true, bytes: json.length };
    }
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface WriteSessionInput {
  uid: string;
  module: string;
  mode?: string;
  topic?: string;
  total_questions: number;
  correct_count: number;
  time_spent_seconds?: number;
  band_estimate?: number | null;
  /**
   * The band XP may actually be paid from — the server's own record of what it
   * graded, clamped by `/api/sessions` (see `lib/grade-band-receipt.ts`).
   *
   * Separate from `band_estimate` because the two answer different questions.
   * The estimate is what the learner is *shown* in their attempts feed and it
   * costs nothing if it is optimistic; the payout is money, and paying it from
   * a number the browser chose made writing and speaking the one farmable XP
   * path in the app. Absent means "no separate ceiling" — the estimate is
   * trusted, which is right for the server-scored exam route.
   */
  xp_band?: number | null;
  source?: string | null;
  activity_type?: string | null;
  skill?: string | null;
  incomplete?: boolean;
  drill_ids?: string[];
  criteria?: { name: string; band: number }[];
  submit_id?: string | null;
  details?: Record<string, unknown> | null;
  /** True when scores came from server-side marking (exams/submit). */
  server_scored?: boolean;
}

interface WriteSessionResult {
  ok: true;
  xp_earned: number;
  duplicate?: boolean;
  sessionId?: string;
  /** Local calendar day the session was filed under (the learner's timezone).
   *  Absent when the write was a dedupe hit — nothing was filed. */
  day?: string;
}

export async function writePracticeSession(
  input: WriteSessionInput,
): Promise<WriteSessionResult> {
  // Bounded here rather than at each caller: these land on the session row and
  // in the recent-sessions aggregate, which every dashboard load reads back.
  const rawModule = typeof input.module === "string" ? input.module.slice(0, 40) : "";
  const incomplete = input.incomplete === true;
  const correct_count = input.correct_count;
  const total_questions = input.total_questions;

  const duration =
    typeof input.time_spent_seconds === "number" &&
    Number.isFinite(input.time_spent_seconds) &&
    input.time_spent_seconds >= 0 &&
    input.time_spent_seconds <= 6 * 3600
      ? Math.floor(input.time_spent_seconds)
      : 0;

  const hasBand =
    typeof input.band_estimate === "number" &&
    Number.isFinite(input.band_estimate) &&
    input.band_estimate >= 0 &&
    input.band_estimate <= 9;

  const cleanCriteria = Array.isArray(input.criteria)
    ? input.criteria
        .filter(
          (c) =>
            c &&
            typeof c.name === "string" &&
            typeof c.band === "number" &&
            c.band >= 0 &&
            c.band <= 9,
        )
        .slice(0, 6)
        .map((c) => ({ name: c.name.slice(0, 60), band: c.band }))
    : [];

  const drillIds = Array.isArray(input.drill_ids)
    ? [...new Set(input.drill_ids.filter((d) => typeof d === "string" && d).map((d) => d.slice(0, 160)))].slice(
        0,
        20,
      )
    : [];

  // `xp_band` when the caller supplied one (a clamped, server-backed band),
  // the reported estimate otherwise.
  const payableBand =
    input.xp_band === undefined ? (hasBand ? input.band_estimate : null) : input.xp_band;

  const baseXp = computeSessionXp({
    module: rawModule,
    correct_count,
    total_questions,
    server_scored: input.server_scored === true,
    incomplete,
    band_estimate: payableBand,
  });
  const completedAt = new Date().toISOString();

  // No key for an incomplete (blank) sheet: handing in nothing neither marks
  // the paper Done on the hub nor turns the real attempt that follows into a
  // quarter-XP retake.
  const testKey =
    !incomplete &&
    TEST_COMPLETION_MODULES.has(rawModule) &&
    typeof input.source === "string" &&
    input.source &&
    typeof input.activity_type === "string" &&
    input.activity_type
      ? `${rawModule}:${input.source}:${input.activity_type}`
      : null;

  const tab =
    rawModule === "drill"
      ? typeof input.skill === "string"
        ? input.skill.slice(0, 40)
        : ""
      : rawModule;

  const clientSubmitId =
    typeof input.submit_id === "string" && input.submit_id.length > 0
      ? input.submit_id.slice(0, 120)
      : null;
  const dedupeKey =
    clientSubmitId ??
    (typeof input.source === "string" &&
    input.source &&
    typeof input.activity_type === "string"
      ? `${rawModule}|${input.source}|${input.activity_type}|${incomplete ? "i" : "c"}`
      : null);

  const userRef = db.collection("profiles").doc(input.uid);

  const details = sanitizeDetails(input.details);

  const sessionRecord = {
    // Strings or nothing. Both came straight off the request body, so a
    // non-string was stored as sent — any size — and `topic` is rendered as the
    // session's label, where an object takes the dashboard down with it.
    mode: typeof input.mode === "string" && input.mode ? input.mode.slice(0, 40) : rawModule,
    ...(typeof input.topic === "string" ? { topic: input.topic.slice(0, 200) } : {}),
    total_questions,
    correct_count,
    time_spent_seconds: duration,
    ...(rawModule ? { module: rawModule } : {}),
    ...(hasBand ? { band_estimate: input.band_estimate } : {}),
    ...(typeof input.source === "string" && input.source
      ? { source: input.source.slice(0, 200) }
      : {}),
    ...(typeof input.activity_type === "string" && input.activity_type
      ? { activity_type: input.activity_type.slice(0, 80) }
      : {}),
    ...(typeof input.skill === "string" && input.skill
      ? { skill: input.skill.slice(0, 40) }
      : {}),
    ...(incomplete ? { incomplete: true } : {}),
    ...(tab ? { tab } : {}),
    ...(cleanCriteria.length > 0 ? { criteria: cleanCriteria } : {}),
    ...(details ? { details } : {}),
    ...(input.server_scored ? { server_scored: true } : {}),
    completed_at: completedAt,
  };

  const sessionRef = db.collection("practice_sessions").doc();
  const recentRef = userRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
  const skillsRef = userRef.collection(AGGREGATES_COLLECTION).doc(SKILLS_DOC);
  const drillsRef = userRef.collection(AGGREGATES_COLLECTION).doc(COMPLETED_DRILLS_DOC);
  const dedupeRef = dedupeKey
    ? userRef
        .collection(AGGREGATES_COLLECTION)
        .doc(`dedupe_${dedupeDocId(input.uid, dedupeKey)}`)
    : null;

  const completedTestsRef = userRef
    .collection(AGGREGATES_COLLECTION)
    .doc(COMPLETED_TESTS_DOC);

  const result = await db.runTransaction(async (tx) => {
    const seasonId = currentSeason().id;
    // Serialize a learner's submissions before reading any derived state.
    // SELECT FOR UPDATE cannot lock an absent row, so create the profile if
    // needed first. The unique-key claim also makes concurrent first sessions
    // wait for each other; it never replaces an existing profile. Claim and
    // locking read are one round trip (`getOrCreate`).
    const profileTxSnap = await txGetOrCreate(tx, userRef, {});

    // The timezone that names today's activity row comes off this snapshot,
    // read under the row lock — not a separate pre-transaction read.
    const tz = profileTimeZone(profileTxSnap.exists ? profileTxSnap.data() : null);
    const today = localDateString(tz);
    const dailyRef = userRef.collection("dailyActivity").doc(today);

    // Every other document this submit reads, fetched and row-locked in ONE
    // statement (it used to be one `SELECT … FOR UPDATE` round trip each).
    // Locks are taken in this order, all after the profile lock, which is what
    // serializes a learner's writes. The ranked score doc is included so
    // `applyRankedXp` finds it in the transaction cache; on a dedupe hit or a
    // zero-XP session the extra locks are simply released at commit.
    const wanted = [
      dedupeRef,
      recentRef,
      dailyRef,
      testKey ? completedTestsRef : null,
      drillIds.length > 0 ? drillsRef : null,
      baseXp > 0 ? scoreRef(seasonId, input.uid) : null,
    ].filter((ref) => ref !== null);
    const snaps = await txGetAll(tx, wanted);
    const byPath = new Map(wanted.map((ref, i) => [ref.path, snaps[i]!]));
    const readOf = (ref: DocRef | null) => (ref ? byPath.get(ref.path) ?? null : null);
    const recentSnap = readOf(recentRef)!;
    const dailyTxSnap = readOf(dailyRef)!;
    const completedTestsSnap = testKey ? readOf(completedTestsRef) : null;
    const drillsSnap = drillIds.length > 0 ? readOf(drillsRef) : null;

    if (dedupeRef) {
      const prev = readOf(dedupeRef)!;
      if (prev.exists) {
        const prevData = prev.data()!;
        const prevAt = Date.parse(String(prevData.completedAt ?? 0));
        if (!Number.isNaN(prevAt) && Date.now() - prevAt < DEDUPE_WINDOW_MS) {
          return {
            ok: true as const,
            xp_earned: typeof prevData.xp_earned === "number" ? prevData.xp_earned : 0,
            duplicate: true,
            sessionId: typeof prevData.sessionId === "string" ? prevData.sessionId : undefined,
          };
        }
      }
    }

    const existing = (
      recentSnap.exists ? recentSnap.data()?.sessions : []
    ) as SessionFingerprint[];

    // Streak: crossing today's practice bar advances the streak in this same
    // atomic write, from the profile read once above under the row lock.
    const problemInc = incomplete ? 0 : 1;
    const problemsToday =
      (dailyTxSnap.exists ? Number(dailyTxSnap.data()?.problemsSolved) || 0 : 0) +
      problemInc;
    const streakOutcome = computeStreakAdvance(
      (profileTxSnap.exists ? profileTxSnap.data() : {}) as StreakData,
      tz,
      today,
      problemsToday >= STREAK_MIN_PROBLEMS,
    );

    // Has this exact paper (or every drill in this set) been finished before?
    // Read from the same aggregates that already record it, so nothing new is
    // stored to answer the question. Both were read above, before any write,
    // because the completed lists are appended to further down.
    const doneDrillIds = (
      drillsSnap?.exists ? (drillsSnap.data()?.ids as string[]) : []
    ) ?? [];

    // "Seen" means the material overlaps, not that the key matches exactly.
    // The scopes of one paper share an answer key: `full` covers every
    // `passage-N`/`section-N`, so a full paper after any part of it — or a
    // part after the full paper — is a retake. Parts of the *same* paper done
    // one at a time stay first attempts of fresh material. Without the
    // overlap, submitting each part once (any answers — the response carries
    // the key) and then the full paper perfectly was three cheap probes and a
    // full-XP band 9.
    const doneTestKeys =
      ((completedTestsSnap?.exists
        ? (completedTestsSnap.data()?.keys as string[])
        : []) ?? []);
    const paperPrefix =
      testKey !== null ? `${rawModule}:${input.source}:` : null;
    const seenBefore = testKey
      ? doneTestKeys.some(
          (k) =>
            k === testKey ||
            k === `${paperPrefix}full` ||
            (testKey === `${paperPrefix}full` && k.startsWith(paperPrefix!)),
        )
      : drillIds.length > 0 && drillIds.every((id) => doneDrillIds.includes(id));

    const xp_earned = seenBefore ? Math.round(baseXp * RETAKE_XP_FACTOR) : baseXp;

    // Built here, not earlier: `xp_earned` is one of the fingerprint's fields
    // and the home dashboard sums it for "XP this week", so a fingerprint made
    // before the retake reduction would report the full award and drift from
    // the profile total.
    const fp = toFingerprint({ ...sessionRecord, xp_earned });
    const sessions = prependCapped(existing ?? [], fp, RECENT_SESSIONS_LIMIT);

    // Ranked (leaderboard) XP — same transaction, different number. Profile XP
    // is private and generous; ranked XP is a public claim about effort, so it
    // is capped per day (see record.ts). Not wrapped in try/catch on purpose:
    // a failed write here aborts the surrounding SQL transaction anyway, and a
    // session that silently awards profile XP but no rank is the harder bug.
    //
    // The day key is the *season's* timezone, not the learner's: the season is
    // a shared object, so a learner in UTC+12 must not open an eighth day on
    // the week strip or a second daily allowance at the boundary.
    if (xp_earned > 0) {
      const profileData = profileTxSnap.exists ? profileTxSnap.data() : {};
      await applyRankedXp(tx, {
        uid: input.uid,
        displayName: String(profileData.displayName || "Student"),
        tier: String(profileData.leagueTier || DEFAULT_TIER),
        seasonId,
        xpEarned: xp_earned,
        today: localDateString(SEASON_TZ),
        nowIso: completedAt,
      });
    }

    // Optional trim of completed drills if we're about to grow the list a lot.
    let drillIdsToWrite = drillIds;
    if (drillIds.length > 0) {
      const existingIds = doneDrillIds;
      if (existingIds.length + drillIds.length > MAX_COMPLETED_DRILL_IDS) {
        // Keep newest union, drop oldest overflow (arrayUnion can't reorder —
        // rewrite capped list).
        const merged = [...new Set([...existingIds, ...drillIds])].slice(
          -MAX_COMPLETED_DRILL_IDS,
        );
        tx.set(
          drillsRef,
          { ids: merged, updatedAt: completedAt },
          { merge: true },
        );
        drillIdsToWrite = []; // already wrote
      }
    }

    tx.set(sessionRef, {
      user_id: input.uid,
      ...sessionRecord,
      xp_earned,
      ...(seenBefore ? { retake: true } : {}),
    });

    const userUpdate: Record<string, unknown> = { last_active_date: today };
    if (xp_earned > 0) userUpdate.xp = FieldValue.increment(xp_earned);
    // Fold in streak advancement (empty {} when today isn't earned yet).
    Object.assign(userUpdate, streakOutcome.updates);
    if (streakOutcome.freezeDelta) {
      userUpdate.streakFreezes = FieldValue.increment(streakOutcome.freezeDelta);
    }
    tx.set(userRef, userUpdate, { merge: true });

    // The day's row carries both counters, and each is written on its own
    // condition: today's XP is what the dashboard sums for "XP this week"
    // (`lib/daily-xp.ts`) — the capped session list is only a floor — so a
    // payout must reach the row even if the XP policy ever starts crediting an
    // attempt that does not count as a problem solved (today an incomplete one
    // earns nothing, so the two conditions coincide).
    if (problemInc > 0 || xp_earned > 0) {
      tx.set(
        dailyRef,
        {
          ...(problemInc > 0
            ? { problemsSolved: FieldValue.increment(problemInc) }
            : {}),
          ...(xp_earned > 0 ? dayXpIncrement(xp_earned) : {}),
          date: today,
          timezone: tz,
        },
        { merge: true },
      );
    }

    if (drillIdsToWrite.length > 0) {
      tx.set(
        drillsRef,
        { ids: FieldValue.arrayUnion(...drillIdsToWrite), updatedAt: completedAt },
        { merge: true },
      );
    }
    if (testKey) {
      tx.set(
        completedTestsRef,
        { keys: FieldValue.arrayUnion(testKey), updatedAt: completedAt },
        { merge: true },
      );
    }

    tx.set(recentRef, { sessions, updatedAt: completedAt });
    tx.set(skillsRef, computeSkillStats(sessions));

    if (dedupeRef) {
      tx.set(dedupeRef, {
        key: dedupeKey,
        completedAt,
        xp_earned,
        sessionId: sessionRef.id,
      });
    }

    return {
      ok: true as const,
      xp_earned,
      sessionId: sessionRef.id,
      day: today,
    };
  });

  // Today's Plan ticks itself for work it can prove the learner did — the
  // drill the plan linked to, the paper it named. Best-effort and after the
  // commit: it is derived from a session that is already recorded, so a plan
  // that cannot be written must not take the session down with it. Before
  // `invalidateHomePayload`, or the dashboard could re-cache the untick.
  if (!result.duplicate && result.day) {
    try {
      await autoCompletePlanTasks(input.uid, result.day, {
        module: rawModule,
        source: typeof input.source === "string" ? input.source : null,
        activityType: typeof input.activity_type === "string" ? input.activity_type : null,
        drillIds: drillIds,
        incomplete,
      });
    } catch (e) {
      console.error("plan auto-complete failed:", e);
    }
  }

  invalidateHomePayload(input.uid);
  return result;
}
