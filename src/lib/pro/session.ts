/**
 * Profile Pro flag — no catalog I/O.
 * Grade, AI, and admission gates import from here so they do not pull the
 * Cambridge book index into those serverless functions.
 */
import { cache } from "react";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { hasAdmissionAccess, isProActive } from "@/lib/pro/access";
import { gradeTierOf, type GradeTier } from "@/lib/grade-quota";

/** Resolve Pro from the session cookie + profiles doc. */
export async function getSessionIsPro(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  return getUserIsPro(user.uid);
}

/**
 * Pro status **and whether it was actually read**.
 *
 * `getUserIsPro` below answers `false` when the profile read fails, which is
 * the right call for a gate in front of content: never hand out paid material
 * on an error. It is the wrong answer for a gate in front of *work the learner
 * has already done*. A learner submitting a drill during a connection spike
 * was told "Pro required" — a sentence about their account, for an event that
 * had nothing to do with their account — and the attempt was lost. Callers
 * that are about to refuse someone their own score read `degraded` and answer
 * 503 instead, so the browser retries rather than the reader re-buying.
 */
export const readUserPro = cache(
  async (
    uid: string,
  ): Promise<{ isPro: boolean; degraded: boolean; plan: string | null }> => {
    try {
      const snap = await db.collection("profiles").doc(uid).get();
      if (!snap.exists) return { isPro: false, degraded: false, plan: null };
      const data = snap.data();
      const plan = typeof data?.proPlan === "string" ? data.proPlan : null;
      return { isPro: isProActive(data), degraded: false, plan };
    } catch (error) {
      // A read failure is NOT proof the user is free — it downgrades a paying
      // customer to the paywall. We still fail closed (never hand out paid
      // content on an error), but it must be visible in logs, because the
      // symptom users report is "I'm Pro and the app is locked" with nothing
      // recorded anywhere to explain it.
      console.error("[pro.getUserIsPro] profile read failed; denying Pro for", uid, error);
      return { isPro: false, degraded: true, plan: null };
    }
  },
);

/** Per-request dedupe — exam shell + audio gate often both need Pro status. */
export const getUserIsPro = cache(async (uid: string): Promise<boolean> => {
  return (await readUserPro(uid)).isPro;
});

/** The AI-grade allowance this account gets — see `gradeTierOf`. */
export const getUserGradeTier = cache(async (uid: string): Promise<GradeTier> => {
  const { isPro, plan } = await readUserPro(uid);
  return gradeTierOf(isPro, plan);
});

/**
 * Whole-surface Pro gate (Writing drills, Roadmap and its Speaking room,
 * Universities) — no free sample, so this is just the session's Pro flag.
 * Development: always allow, the same as `canAccessTestPack`.
 */
export async function canUseProFeature(): Promise<boolean> {
  if (process.env.NODE_ENV === "development") return true;
  return getSessionIsPro();
}

/**
 * Admission Center (packages, lessons, 1-on-1, universities).
 * 6-month / lifetime only. Development: always allow.
 */
export async function canAccessAdmission(): Promise<{
  allowed: boolean;
  isPro: boolean;
}> {
  const user = await getUser();
  if (!user) {
    if (process.env.NODE_ENV === "development") {
      return { allowed: true, isPro: true };
    }
    return { allowed: false, isPro: false };
  }
  try {
    const snap = await db.collection("profiles").doc(user.uid).get();
    const data = snap.exists ? snap.data() : null;
    const isPro = isProActive(data);
    const allowed = hasAdmissionAccess(data);
    if (process.env.NODE_ENV === "development") {
      return { allowed: true, isPro: true };
    }
    return { allowed, isPro };
  } catch (error) {
    console.error("[pro.canAccessAdmission] profile read failed; denying", user.uid, error);
    return { allowed: false, isPro: false };
  }
}
