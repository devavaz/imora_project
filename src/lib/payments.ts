import { createHash } from "crypto";
import { adminDb } from "@/lib/firebase/admin";

export const PLANS = {
  monthly:   { amount: 59000,  durationDays: 30,  label: "Monthly" },
  fivemonth: { amount: 200000, durationDays: 150, label: "5-Month" },
  yearly:    { amount: 400000, durationDays: 365, label: "1-Year" },
} as const;

export type PlanId = keyof typeof PLANS;

export function md5(...parts: (string | number)[]) {
  return createHash("md5").update(parts.join("")).digest("hex");
}

/** Activate Pro on a user's profile and return the expiry ISO string. */
export async function activateSubscription(uid: string, plan: PlanId): Promise<string> {
  const { durationDays } = PLANS[plan];
  const now = new Date();

  // If user already has an active Pro subscription, extend from current expiry
  const profileSnap = await adminDb.collection("profiles").doc(uid).get();
  const existing = profileSnap.exists ? profileSnap.data() : null;
  const base =
    existing?.proExpiresAt && new Date(existing.proExpiresAt) > now
      ? new Date(existing.proExpiresAt)
      : now;

  const expiresAt = new Date(base.getTime() + durationDays * 86_400_000).toISOString();

  await adminDb.collection("profiles").doc(uid).set(
    {
      isPro: true,
      proExpiresAt: expiresAt,
      proPlan: plan,
      proActivatedAt: now.toISOString(),
    },
    { merge: true },
  );

  return expiresAt;
}
