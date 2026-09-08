import { db, type Tx } from "@/lib/db";
import { isProActive } from "@/lib/plans";

/**
 * Add N days of Pro to an account without touching its paid plan.
 *
 * `activateSubscription` is the wrong tool for a reward: it stamps `proPlan`
 * with a catalog plan id, so granting a 7-day invite trial through it would
 * write `proPlan: "1month"` and the account would read as a paying customer in
 * the revenue tools. This writes time only, and a plan label that is not a
 * catalog id.
 *
 * Two invariants, both learned from `activateSubscriptionInTx`:
 *
 * - **Extend, never overwrite.** Days are added on top of an unexpired
 *   subscription (`base = max(now, existing expiry)`), so rewarding a reader
 *   who already bought 6 months adds to it instead of cutting it to 30 days.
 * - **Never downgrade a real plan.** `proPlan` is only set when the account has
 *   no *active* Pro; a paying customer keeps their plan id and just gains days,
 *   which is what keeps `hasAdmissionAccess` (it reads `proPlan`) from
 *   revoking the Admission Center as a side effect of a reward.
 *
 * Lifetime accounts (`isPro` with no expiry) are left alone entirely — there
 * is no expiry to extend and writing one would take Pro *away*.
 */
export async function grantProDaysInTx(
  tx: Tx,
  uid: string,
  days: number,
  planLabel: string,
): Promise<string | null> {
  if (!Number.isFinite(days) || days <= 0) return null;

  const profileRef = db.collection("profiles").doc(uid);
  const snap = await tx.get(profileRef);
  const existing = snap.exists ? snap.data() : null;
  const now = new Date();

  const activeNow = isProActive(existing);
  const existingExpiry =
    typeof existing?.proExpiresAt === "string" ? existing.proExpiresAt : null;

  // Lifetime: active Pro with no expiry. Nothing to extend.
  if (activeNow && !existingExpiry) return null;

  const base =
    existingExpiry && new Date(existingExpiry) > now ? new Date(existingExpiry) : now;
  const nextExpiry = new Date(base.getTime() + days * 86_400_000).toISOString();

  const patch: Record<string, unknown> = {
    isPro: true,
    proExpiresAt: nextExpiry,
    proActivatedAt: now.toISOString(),
  };
  // Only claim the plan slot when nothing paid is sitting in it.
  if (!activeNow) {
    patch.proPlan = planLabel;
    patch.proGrantedBy = "system";
  }

  tx.set(profileRef, patch, { merge: true });
  return nextExpiry;
}

/** Standalone version for callers that own no transaction. */
export function grantProDays(
  uid: string,
  days: number,
  planLabel: string,
): Promise<string | null> {
  return db.runTransaction((tx) => grantProDaysInTx(tx, uid, days, planLabel));
}
