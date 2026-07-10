import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "firebase-admin/firestore";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  AGGREGATES_COLLECTION,
  COMPLETED_DRILLS_DOC,
  COMPLETED_TESTS_DOC,
  RECENT_DOC,
  TEST_COMPLETION_MODULES,
  prependCapped,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";

const XP_PER_CORRECT = 10;

// POST /api/sessions — save a completed practice session
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 30 sessions / 5 min per user. A real session takes minutes; anything tighter is abuse.
  const limited = checkRateLimit(callerKey(request, user.uid), {
    scope: "sessions.post",
    limit: 30,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const { mode, topic, total_questions, correct_count, time_spent_seconds, module, band_estimate, source, activity_type, criteria, skill, incomplete, drill_ids } = body;

    if (
      typeof correct_count !== "number" ||
      typeof total_questions !== "number" ||
      !Number.isInteger(correct_count) ||
      !Number.isInteger(total_questions) ||
      correct_count < 0 ||
      total_questions < 0 ||
      correct_count > total_questions ||
      total_questions > 200
    ) {
      return NextResponse.json({ error: "Invalid session data" }, { status: 400 });
    }

    // Optional IELTS fields (sent by the exam shells). band_estimate is the
    // estimated band (0–9); module is the skill ("listening"/"reading"/…).
    const hasBand =
      typeof band_estimate === "number" && band_estimate >= 0 && band_estimate <= 9;

    // Per-criterion bands from graded Writing/Speaking — validated and capped
    // so the home accuracy card can average each descriptor over time.
    const cleanCriteria = Array.isArray(criteria)
      ? criteria
          .filter(
            (c: unknown): c is { name: string; band: number } =>
              !!c &&
              typeof (c as { name?: unknown }).name === "string" &&
              typeof (c as { band?: unknown }).band === "number" &&
              (c as { band: number }).band >= 0 &&
              (c as { band: number }).band <= 9,
          )
          .slice(0, 6)
          .map((c) => ({ name: c.name.slice(0, 60), band: c.band }))
      : [];

    // Drill ids completed in this session — recorded so the drills list can show
    // a "done" checkmark across devices. Sanitised: strings only, deduped, capped.
    const drillIds = Array.isArray(drill_ids)
      ? [...new Set(
          drill_ids
            .filter((d: unknown): d is string => typeof d === "string" && d.length > 0)
            .map((d) => d.slice(0, 160)),
        )].slice(0, 20)
      : [];

    const xp_earned = correct_count * XP_PER_CORRECT;
    const completedAt = new Date().toISOString();

    // Completion key for /tests cards: `${module}:${source}:${activity_type}`
    // (e.g. "reading:cambridge-18/test-1:full"). Only for full-test skills with a
    // source + activity type; matched against a card's precomputed sessionKey.
    const rawSessionModule = typeof module === "string" && module ? module : (typeof mode === "string" ? mode : "");
    const testKey =
      TEST_COMPLETION_MODULES.has(rawSessionModule) &&
      typeof source === "string" && source &&
      typeof activity_type === "string" && activity_type
        ? `${rawSessionModule}:${source}:${activity_type}`
        : null;

    // Denormalised skill tab the Attempts history filters on. Drills are stored
    // as module "drill" but fold under their real skill; everything else uses
    // its module. Persisting it lets Attempts paginate with an indexed query
    // (≤PAGE_SIZE reads) instead of scanning the collection in memory.
    const rawModule = typeof module === "string" && module ? module : (typeof mode === "string" ? mode : "");
    const tab = rawModule === "drill"
      ? (typeof skill === "string" ? skill : "")
      : rawModule;

    const sessionRecord = {
      mode,
      topic,
      total_questions,
      correct_count,
      xp_earned,
      time_spent_seconds: time_spent_seconds || 0,
      ...(typeof module === "string" && module ? { module } : {}),
      ...(hasBand ? { band_estimate } : {}),
      ...(typeof source === "string" && source ? { source } : {}),
      ...(typeof activity_type === "string" && activity_type ? { activity_type } : {}),
      // Drill-only: the skill tab it folds under in Attempts, and whether the
      // user left before finishing the full set.
      ...(typeof skill === "string" && skill ? { skill } : {}),
      ...(incomplete === true ? { incomplete: true } : {}),
      ...(tab ? { tab } : {}),
      ...(cleanCriteria.length > 0 ? { criteria: cleanCriteria } : {}),
      completed_at: completedAt,
    };

    const userRef = adminDb.collection("profiles").doc(user.uid);
    const today = completedAt.split("T")[0];

    // The session insert and the profile XP/last-active bump are independent —
    // commit them as one atomic batch (one round-trip instead of two).
    // Streak is managed exclusively by /api/profile/daily to avoid conflicting
    // logic (streak freezes, 3-problem requirement, etc.)
    const batch = adminDb.batch();
    batch.set(adminDb.collection("practice_sessions").doc(), {
      user_id: user.uid,
      ...sessionRecord,
    });
    batch.set(
      userRef,
      {
        xp: FieldValue.increment(xp_earned),
        last_active_date: today,
      },
      { merge: true }
    );
    // Increment today's problem count so the streak system can verify the user
    // solved ≥3 problems before extending their streak on the next login.
    // Writing/speaking sessions have 0 total_questions (subjective tasks), so
    // every session counts as at least 1 to avoid locking out non-drill users.
    batch.set(
      userRef.collection("dailyActivity").doc(today),
      { problemsSolved: FieldValue.increment(Math.max(1, total_questions)), date: today },
      { merge: true }
    );
    // Fold completed drill ids into the per-user aggregate doc (single read to
    // hydrate the drills list). arrayUnion dedupes; part of the atomic batch.
    if (drillIds.length > 0) {
      batch.set(
        userRef.collection(AGGREGATES_COLLECTION).doc(COMPLETED_DRILLS_DOC),
        { ids: FieldValue.arrayUnion(...drillIds), updatedAt: completedAt },
        { merge: true },
      );
    }
    // Same pattern for full/part tests → drives the /tests hub checkmarks.
    if (testKey) {
      batch.set(
        userRef.collection(AGGREGATES_COLLECTION).doc(COMPLETED_TESTS_DOC),
        { keys: FieldValue.arrayUnion(testKey), updatedAt: completedAt },
        { merge: true },
      );
    }
    await batch.commit();

    // Keep the home dashboard's "recent sessions" cache fresh so it never has to
    // run a 50-row query. Transaction guards against concurrent session writes.
    // Best-effort: a failure here must not fail the session save.
    try {
      const recentRef = userRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
      const fp = toFingerprint(sessionRecord);
      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(recentRef);
        const existing = (snap.exists ? snap.data()?.sessions : []) as SessionFingerprint[];
        tx.set(recentRef, {
          sessions: prependCapped(existing ?? [], fp),
          updatedAt: completedAt,
        });
      });
    } catch (cacheErr) {
      console.error("recent-sessions cache update failed:", cacheErr);
    }

    return NextResponse.json({ ok: true, xp_earned });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
