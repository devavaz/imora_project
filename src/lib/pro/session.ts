/**
 * Profile Pro flag — no catalog I/O.
 * Grade, AI, and admission gates import from here so they do not pull the
 * Cambridge book index into those serverless functions.
 */
import { cache } from "react";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { hasAdmissionAccess, isProActive } from "@/lib/pro/access";

/** Resolve Pro from the session cookie + profiles doc. */
export async function getSessionIsPro(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  return getUserIsPro(user.uid);
}

/** Per-request dedupe — exam shell + audio gate often both need Pro status. */
export const getUserIsPro = cache(async (uid: string): Promise<boolean> => {
  try {
    const snap = await db.collection("profiles").doc(uid).get();
    if (!snap.exists) return false;
    return isProActive(snap.data());
  } catch (error) {
    // A read failure is NOT proof the user is free — it downgrades a paying
    // customer to the paywall. We still fail closed (never hand out paid
    // content on an error), but it must be visible in logs, because the
    // symptom users report is "I'm Pro and the app is locked" with nothing
    // recorded anywhere to explain it.
    console.error("[pro.getUserIsPro] profile read failed; denying Pro for", uid, error);
    return false;
  }
});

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
