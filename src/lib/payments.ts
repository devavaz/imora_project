import { db, type Tx } from "@/lib/db";
import {
  isKnownPlanId,
  isProActive,
  planInfo,
  type KnownPlanId,
} from "@/lib/plans";
import { markReferralConvertedToPro } from "@/lib/referrals/server";
import { grantInviterReward } from "@/lib/invites/server";
import { trackServerAsync } from "@/lib/analytics/server";
import { runAfterResponse } from "@/lib/after-response";

export {
  PLANS,
  isPlanId,
  isKnownPlanId,
  planInfo,
  type KnownPlanId,
} from "@/lib/plans";

/**
 * Paid catalog plans (including retired ones, so an order or transfer made
 * before a plan came off sale still activates) plus admin-only lifetime.
 */
export type AdminGrantPlan = KnownPlanId | "lifetime";

export function isAdminGrantPlan(plan: unknown): plan is AdminGrantPlan {
  return plan === "lifetime" || isKnownPlanId(plan);
}

/** Who activated Pro — never default paid webhooks to "admin". */
type ProGrantSource = "admin" | "lemonsqueezy" | "manual" | "system";

/**
 * Core activation, composable into a caller-owned transaction — the LS webhook
 * runs this in the SAME transaction as its order idempotency check + status
 * write, so two concurrent webhook retries can't both activate (the tx.get
 * takes a row lock). Does NOT stamp referral conversion; callers do that after
 * their transaction commits.
 */
export async function activateSubscriptionInTx(
  tx: Tx,
  uid: string,
  plan: AdminGrantPlan,
  source: ProGrantSource = "system",
): Promise<string | null> {
  if (!isAdminGrantPlan(plan)) {
    throw new Error("Invalid plan");
  }
  const profileRef = db.collection("profiles").doc(uid);
  // Lifetime is always an admin action even if caller forgot the source.
  const grantedBy: ProGrantSource =
    plan === "lifetime" ? "admin" : source;

  const snap = await tx.get(profileRef);
  const existing = snap.exists ? snap.data() : null;
  const now = new Date();

  if (plan === "lifetime") {
    tx.set(
      profileRef,
      {
        isPro: true,
        proExpiresAt: null,
        proPlan: "lifetime",
        proActivatedAt: now.toISOString(),
        proGrantedBy: grantedBy,
      },
      { merge: true },
    );
    return null;
  }

  // Lifetime (active Pro with no expiry) outranks every timed plan: writing an
  // expiry here would turn it into one, and Pro would lapse when it ran out.
  // Taking lifetime away is `deactivateSubscription`'s job, not a purchase's.
  if (isProActive(existing) && !existing?.proExpiresAt) return null;

  const { durationDays } = planInfo(plan);
  const base =
    existing?.proExpiresAt && new Date(existing.proExpiresAt) > now
      ? new Date(existing.proExpiresAt)
      : now;

  const nextExpiry = new Date(
    base.getTime() + durationDays * 86_400_000,
  ).toISOString();

  tx.set(
    profileRef,
    {
      isPro: true,
      proExpiresAt: nextExpiry,
      proPlan: plan,
      proActivatedAt: now.toISOString(),
      proGrantedBy: grantedBy,
    },
    { merge: true },
  );

  return nextExpiry;
}

/**
 * Take back the days a refunded purchase bought, inside the caller's
 * transaction (the webhook's, beside the order's own status write).
 *
 * The purchase *added* `durationDays` to whatever was there, so the refund
 * subtracts exactly that and no more: time bought before or after it, or
 * granted by an invite reward, is not this order's to remove. An expiry that
 * lands in the past ends Pro. Lifetime (active, no expiry) is left alone — the
 * purchase did not create it (`activateSubscriptionInTx` returns early on it),
 * so its refund has nothing to undo.
 *
 * Returns the new expiry, or null when Pro ended or nothing changed.
 */
export async function refundSubscriptionInTx(
  tx: Tx,
  uid: string,
  plan: KnownPlanId,
): Promise<string | null> {
  const profileRef = db.collection("profiles").doc(uid);
  const snap = await tx.get(profileRef);
  const existing = snap.exists ? snap.data() : null;
  if (!existing || existing.isPro !== true) return null;
  if (typeof existing.proExpiresAt !== "string" || !existing.proExpiresAt) return null;

  const expiry = Date.parse(existing.proExpiresAt);
  if (Number.isNaN(expiry)) return null;

  const now = new Date();
  const next = expiry - planInfo(plan).durationDays * 86_400_000;
  if (next <= now.getTime()) {
    tx.set(
      profileRef,
      {
        isPro: false,
        proExpiresAt: null,
        proPlan: null,
        proRevokedAt: now.toISOString(),
        proGrantedBy: null,
      },
      { merge: true },
    );
    return null;
  }

  const nextExpiry = new Date(next).toISOString();
  tx.set(profileRef, { proExpiresAt: nextExpiry }, { merge: true });
  return nextExpiry;
}

/**
 * Activate or extend Pro. Transactional so concurrent webhooks don't race.
 * `lifetime` sets isPro with no expiry (isProActive treats missing expiry as active).
 * Returns expiry ISO string, or null for lifetime.
 */
export async function activateSubscription(
  uid: string,
  plan: AdminGrantPlan,
  source: ProGrantSource = "system",
): Promise<string | null> {
  const expiresAt = await db.runTransaction((tx) =>
    activateSubscriptionInTx(tx, uid, plan, source),
  );

  onProActivated(uid, { plan, source });
  return expiresAt;
}

/**
 * Everything that has to happen *because* an account became Pro, in the one
 * place every activation path passes through.
 *
 * There are four such paths — the LemonSqueezy webhook, `activateSubscription`
 * (admin console and the Telegram `/pro` command), and any future PSP — and
 * three consequences that must fire for all of them: the teacher referral is
 * stamped converted, the friend who invited them is paid their reward days,
 * and the payment is recorded in analytics. Wiring those three separately at
 * each call site is how one of them ends up missing from one path and nobody
 * notices until a teacher asks where their commission went.
 *
 * All of it is best-effort and none of it is awaited: a reward or an analytics
 * event must never be able to fail a payment that already succeeded. It is
 * *anchored* all the same (`runAfterResponse`) — unawaited is not the same as
 * unowned, and a bare `void` here meant the reward days and the revenue event
 * raced the serverless freeze on the path that carries most real payments.
 */
export function onProActivated(
  uid: string,
  meta: { plan: AdminGrantPlan; source: ProGrantSource; amountSom?: number },
): void {
  stampReferralConversion(uid);

  // A comped or lifetime grant is not a purchase. Both the invite reward and
  // the revenue event hang off the same predicate, so an admin handing a
  // friend free Pro cannot also mint 30 reward days for whoever invited them
  // — the one way this loop could be farmed without spending a som.
  const isPurchase = meta.source !== "admin" && meta.plan !== "lifetime";

  if (isPurchase) {
    runAfterResponse("invite reward grant", () => grantInviterReward(uid));
  }

  trackServerAsync("payment_confirmed", uid, {
    plan: meta.plan,
    source: meta.source,
    amount_som: meta.amountSom,
    is_revenue: isPurchase,
  });
}

/** Best-effort: stamp teacher referral conversion (never block Pro grant). */
function stampReferralConversion(uid: string): void {
  runAfterResponse("referral conversion stamp", () => markReferralConvertedToPro(uid));
}

/** Immediately revoke Pro (free tier). */
export async function deactivateSubscription(uid: string): Promise<void> {
  const profileRef = db.collection("profiles").doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(profileRef);
    if (!snap.exists) {
      // Still write so a bare grant can be cleared later if profile was partial
      tx.set(
        profileRef,
        {
          isPro: false,
          proExpiresAt: null,
          proPlan: null,
          proRevokedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      return;
    }
    tx.set(
      profileRef,
      {
        isPro: false,
        proExpiresAt: null,
        proPlan: null,
        proRevokedAt: new Date().toISOString(),
        proGrantedBy: null,
      },
      { merge: true },
    );
  });
}
