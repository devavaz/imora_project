/**
 * The server half of the AI-grade budget: check it, then count against it.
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
  gradePeriodKey,
  gradeTierLimit,
  nextGradeUsageIn,
  type GradeModule,
  type GradePeriod,
  type GradeUsageDoc,
} from "@/lib/grade-quota";

export async function assertGradeQuota(
  uid: string,
  isPro: boolean,
  module: GradeModule,
): Promise<
  | { ok: true; limit: number; period: GradePeriod }
  | { ok: false; response: NextResponse }
> {
  const period = gradePeriodForTier(isPro);
  const limit = gradeTierLimit(isPro);
  const label = module === "speaking" ? "speaking" : "writing";
  const window = period === "day" ? "day" : "month";
  const when = period === "day" ? "tomorrow" : "next month";

  if (limit <= 0) {
    // Two different zeros. A free account has no allowance by design — that is
    // an upsell, and `proOnly` is what the client reads to show the paywall
    // instead of a "try again later" toast. A Pro account at zero means
    // GRADE_PRO_DAILY was misconfigured, which is an outage, not an offer.
    //
    // The status and `code` stay as they were: clients route GRADE_LIMIT/429
    // to the Pro screen, and changing either would break that upsell on every
    // build already shipped.
    const proOnly = !isPro;
    return {
      ok: false,
      response: NextResponse.json(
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
      ),
    };
  }

  const key = gradePeriodKey(period);
  const ref = db.collection("grade_usage").doc(uid);

  try {
    const snap = await ref.get();
    const raw = snap.data() as GradeUsageDoc | undefined;
    const check = canGradeInPeriod(raw, limit, period, key, module);
    if (!check.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `AI ${label} grade limit reached (${limit}/${window}). Try again ${when}.`,
            code: "GRADE_LIMIT",
            module,
            period,
            limit,
            used: check.used,
            remaining: 0,
          },
          { status: 429 },
        ),
      };
    }
    return { ok: true, limit, period };
  } catch (e) {
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) {
      console.warn("[grade] quota check failed closed (store issue)");
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Grading is temporarily unavailable. Try again in a moment." },
          { status: 503 },
        ),
      };
    }
    throw e;
  }
}

/** Count a successful Gemini call against the module's budget for its period. */
export async function incrementGradeQuota(
  uid: string,
  module: GradeModule,
  period: GradePeriod,
): Promise<number> {
  const key = gradePeriodKey(period);
  const ref = db.collection("grade_usage").doc(uid);
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const raw = snap.data() as GradeUsageDoc | undefined;
      const next = nextGradeUsageIn(raw, period, key, module);
      tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (period === "day") {
        return module === "speaking" ? (next.speaking ?? 0) : (next.writing ?? 0);
      }
      return module === "speaking" ? (next.speakingMonth ?? 0) : (next.writingMonth ?? 0);
    });
  } catch {
    return -1;
  }
}
