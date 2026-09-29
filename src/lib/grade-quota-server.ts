/**
 * The server half of the AI-grade budget: reserve a grade, then hand it back
 * if the call it paid for produced nothing.
 *
 * Extracted from `/api/grade` when `/api/speaking/grade-audio` arrived — two
 * routes each keeping their own copy of "what does 429 look like" is how two
 * callers end up reading different limits for the same wallet. The
 * pure arithmetic stays in `lib/grade-quota.ts`; this file owns the Firestore
 * doc and the HTTP shape of a refusal.
 */

import { NextResponse } from "next/server";
import { db, FieldValue } from "@/lib/db";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import {
  canGradeInPeriod,
  gradePeriodForTier,
  gradeQuotaKey,
  gradeTierLimit,
  nextGradeUsageIn,
  proGradeMonthlyLimit,
  refundGradeUsageIn,
  type GradeModule,
  type GradePeriod,
  type GradeTier,
  type GradeUsageDoc,
} from "@/lib/grade-quota";

/** The refusal a tier with no allowance gets — `null` when the tier has one. */
function tierRefusal(tier: GradeTier, module: GradeModule): NextResponse | null {
  const isPro = tier !== "free";
  const period = gradePeriodForTier(tier);
  if (gradeTierLimit(tier) > 0) return null;
  const label = module === "speaking" ? "speaking" : "writing";
  // Two different zeros. A free account has no allowance by design — that is
  // an upsell, and `proOnly` is what the client reads to show the paywall
  // instead of a "try again later" toast. A Pro account at zero means
  // GRADE_PRO_MONTHLY was misconfigured, which is an outage, not an offer.
  //
  // The status and `code` stay as they were: clients route GRADE_LIMIT/429
  // to the Pro screen, and changing either would break that upsell on every
  // build already shipped.
  const proOnly = !isPro;
  return NextResponse.json(
    {
      error: proOnly
        ? `AI ${label} feedback is a Pro feature. Upgrade to get an instant band score and line-by-line fixes.`
        : `AI ${label} grading is currently unavailable.`,
      code: "GRADE_LIMIT",
      proOnly,
      module,
      period,
      limit: 0,
      used: 0,
      remaining: 0,
    },
    { status: 429 },
  );
}

/**
 * May this tier see a grade at all? For a cached grade, which costs nothing
 * to serve and so is not counted — but is still the Pro feature. Without this
 * a free account that pasted an essay somebody had already had graded (a
 * model answer, a classmate's) got the band back for free.
 */
export function assertGradeAccess(
  tier: GradeTier,
  module: GradeModule,
): { ok: true } | { ok: false; response: NextResponse } {
  const refusal = tierRefusal(tier, module);
  return refusal ? { ok: false, response: refusal } : { ok: true };
}

/**
 * Check the budget and take one grade from it, in one locked transaction.
 *
 * It used to check here and count after Gemini answered, so every submit
 * that arrived while another was still being graded read the same stale
 * count and all of them passed — and a count write that failed handed the
 * grade out uncounted. Reserving first closes both: the row lock makes
 * concurrent submits queue, and a store failure refuses (503) before any
 * money is spent. The caller hands the grade back with `refundGradeQuota`
 * when the call it reserved for produced nothing.
 */
export async function reserveGradeQuota(
  uid: string,
  tier: GradeTier,
  module: GradeModule,
): Promise<
  | { ok: true; limit: number; period: GradePeriod; key: string; remaining: number }
  | { ok: false; response: NextResponse }
> {
  const refusal = tierRefusal(tier, module);
  if (refusal) return { ok: false, response: refusal };

  const period = gradePeriodForTier(tier);
  const limit = gradeTierLimit(tier);
  const key = gradeQuotaKey(tier);
  const ref = db.collection("grade_usage").doc(uid);

  try {
    const verdict = await db.runTransaction(async (tx) => {
      // `tx.get` locks with SELECT … FOR UPDATE, which cannot lock a row that
      // does not exist yet — so a reader's first two concurrent grades would
      // both read "nothing used". Creating the row first gives the lock
      // something to hold; the loser of that insert waits for the winner.
      await tx.claim(ref, {});
      const snap = await tx.get(ref);
      const raw = snap.data() as GradeUsageDoc | undefined;
      const check = canGradeInPeriod(raw, limit, period, key, module);
      if (!check.allowed) return { allowed: false as const, used: check.used };
      const next = nextGradeUsageIn(raw, period, key, module);
      tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return { allowed: true as const, used: check.used + 1 };
    });

    if (!verdict.allowed) {
      const label = module === "speaking" ? "speaking" : "writing";
      const window = period === "day" ? "day" : "month";
      const when = period === "day" ? "tomorrow" : "next month";
      // A spent trial is an offer, like a free account: `proOnly` puts the
      // paywall in front of the reader instead of "try again next month".
      const trial = tier === "trial";
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: trial
              ? `Your trial included ${limit} AI ${label} grades. Upgrade to Pro for ${proGradeMonthlyLimit()} a month.`
              : `AI ${label} grade limit reached (${limit}/${window}). Try again ${when}.`,
            code: "GRADE_LIMIT",
            ...(trial ? { proOnly: true } : {}),
            module,
            period,
            limit,
            used: verdict.used,
            remaining: 0,
          },
          { status: 429 },
        ),
      };
    }
    return { ok: true, limit, period, key, remaining: Math.max(0, limit - verdict.used) };
  } catch (e) {
    // Fail closed on any store error: a grade we cannot count is a grade we
    // do not give.
    if (!isFirestoreQuotaError(e) && !isFirestoreTransientError(e)) {
      console.warn("[grade] quota reserve failed", e instanceof Error ? e.message : e);
    } else {
      console.warn("[grade] quota reserve failed closed (store issue)");
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Grading is temporarily unavailable. Try again in a moment." },
        { status: 503 },
      ),
    };
  }
}

/**
 * Hand back a grade `reserveGradeQuota` took, because the call failed or the
 * clip held no speech. Best-effort: if the store is down the reader loses one
 * grade, which is the safe direction to be wrong in.
 */
export async function refundGradeQuota(
  uid: string,
  module: GradeModule,
  // Both from the reservation: a key recomputed here would miss a grade
  // reserved just before midnight on the 1st, and a trial's grade entirely.
  period: GradePeriod,
  key: string,
): Promise<void> {
  const ref = db.collection("grade_usage").doc(uid);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const back = refundGradeUsageIn(snap.data() as GradeUsageDoc | undefined, period, key, module);
      if (back) tx.set(ref, { ...back, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
  } catch (e) {
    console.warn("[grade] quota refund failed", e instanceof Error ? e.message : e);
  }
}
