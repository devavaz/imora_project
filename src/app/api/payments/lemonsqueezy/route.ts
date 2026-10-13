import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import {
  activateSubscriptionInTx,
  refundSubscriptionInTx,
  onProActivated,
  isKnownPlanId,
  planInfo,
  type KnownPlanId,
} from "@/lib/payments";
import { UZS_PER_USD } from "@/lib/plans";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** What the order transaction decided — mapped to a response after commit. */
type Outcome =
  | { kind: "unknown-order" }
  | { kind: "duplicate" }
  | { kind: "order-mismatch"; orderUid: unknown; orderPlan: unknown }
  | { kind: "variant-mismatch"; expected: string; paid: unknown }
  | { kind: "underpaid"; paidUsd: number; expectedUsdApprox: number }
  | { kind: "activated"; expiresAt: string | null };

/**
 * `order_refunded` — take back what the order granted.
 *
 * Only a **full** refund of an order **we activated** does anything. A partial
 * refund is a support decision about money, not about access, and is left for
 * a person. The order's status moves `completed → refunded` in the same
 * transaction as the profile write, so a redelivered event finds nothing left
 * to undo — the same idempotency the activation path has.
 *
 * LemonSqueezy only sends this event if the webhook is subscribed to it in
 * their dashboard; until then refunds stay a manual `/revokepro`.
 */
async function handleRefund(
  payload: Record<string, unknown>,
  { uid, plan, orderId }: { uid: string; plan: KnownPlanId; orderId: string | undefined },
) {
  const attrs = (payload.data as { attributes?: Record<string, unknown> } | undefined)
    ?.attributes;
  if (!orderId || attrs?.status !== "refunded") {
    console.warn("LS webhook: refund not applied automatically", {
      uid,
      plan,
      orderId: orderId ?? null,
      status: attrs?.status ?? null,
    });
    return NextResponse.json({ ok: true });
  }

  try {
    const orderRef = db.collection("payment_orders").doc(orderId);
    const outcome = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) return "unknown-order" as const;
      const order = orderSnap.data()!;
      if (order.uid !== uid || order.plan !== plan) return "order-mismatch" as const;
      // Never activated, or already refunded: nothing of ours to take back.
      if (order.status !== "completed") return "nothing-to-undo" as const;

      const expiresAt = await refundSubscriptionInTx(tx, uid, plan);
      tx.update(orderRef, {
        status: "refunded",
        refundedAt: new Date().toISOString(),
        proExpiresAtAfterRefund: expiresAt,
      });
      return "refunded" as const;
    });

    if (outcome === "unknown-order" || outcome === "order-mismatch") {
      console.error("LS webhook: refund for an order we cannot match", { orderId, uid, plan, outcome });
      return NextResponse.json({ error: "Unknown order" }, { status: 400 });
    }
    console.warn("LS webhook: refund processed", { orderId, uid, plan, outcome });
    return NextResponse.json({ ok: true, outcome });
  } catch (e) {
    return apiError(e, "Refund handling failed");
  }
}

// POST /api/payments/lemonsqueezy — LemonSqueezy webhook
//
// Events: order_created | subscription_created | order_refunded
// Custom data from create-order: uid, plan, order_id
//
// Best practices:
// - HMAC verification with timing-safe compare
// - Validate plan against PLANS *or* LEGACY_PLANS: an order created before a
//   plan came off sale must still activate when it is paid. What can
//   be bought is create-order's job; this only honours orders we created.
// - Idempotency check + activation + order status write in ONE transaction,
//   so concurrent webhook retries can't double-activate (tx.get row-locks
//   the order; the loser of the race sees status "completed" and no-ops)
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-signature") ?? "";
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET ?? "";

  if (!verifySignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const meta = payload.meta as Record<string, unknown> | undefined;
  const eventName = meta?.event_name as string | undefined;
  const customData = meta?.custom_data as Record<string, string> | undefined;

  const uid = customData?.uid;
  const planRaw = customData?.plan;
  const orderId = customData?.order_id;

  if (!uid || !isKnownPlanId(planRaw)) {
    // Not our checkout (or test ping) — acknowledge so LS doesn't retry forever.
    return NextResponse.json({ ok: true });
  }
  const plan: KnownPlanId = planRaw;

  if (eventName === "order_refunded") {
    return handleRefund(payload, { uid, plan, orderId });
  }

  if (eventName !== "order_created" && eventName !== "subscription_created") {
    return NextResponse.json({ ok: true });
  }

  // A test-mode event is signed with the same secret as a live one. Honouring
  // it in production would let a test checkout activate real Pro.
  const isProdDeployment = process.env.VERCEL_ENV
    ? process.env.VERCEL_ENV === "production"
    : process.env.NODE_ENV === "production";
  if (meta?.test_mode === true && isProdDeployment) {
    console.error("LS webhook: test-mode event refused in production", { uid, plan, eventName });
    return NextResponse.json({ ok: true, ignored: "test-mode" });
  }

  // Fail closed without our create-order record — prevents spoofed custom_data
  // activations that never hit the pending payment_orders collection.
  if (!orderId) {
    console.error("LS webhook: missing order_id in custom_data", { uid, plan, eventName });
    return NextResponse.json({ error: "Missing order_id" }, { status: 400 });
  }

  // Payment attributes are pure payload reads — resolve them up front.
  const attrs = (payload.data as { attributes?: Record<string, unknown> } | undefined)
    ?.attributes;
  const firstItem = attrs?.first_order_item as { variant_id?: unknown } | undefined;
  const paidVariant = firstItem?.variant_id ?? attrs?.variant_id;
  const totalCents = attrs?.total;

  // Only money that arrived activates. An `order_created` also fires for
  // pending and failed checkouts; a subscription that isn't active is a card
  // that didn't charge. Acknowledged (not 4xx) so LS doesn't retry forever.
  const status = attrs?.status;
  const paidStatus =
    eventName === "order_created"
      ? status === "paid"
      : status === "active" || status === "on_trial";
  if (!paidStatus) {
    console.warn("LS webhook: event without a paid status — not activating", {
      orderId,
      eventName,
      status: status ?? null,
    });
    return NextResponse.json({ ok: true, ignored: "unpaid-status" });
  }

  try {
    const orderRef = db.collection("payment_orders").doc(orderId);

    const outcome = await db.runTransaction<Outcome>(async (tx) => {
      // Row-locked read: a concurrent retry blocks here until this delivery
      // commits, then sees status "completed" and returns duplicate.
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) return { kind: "unknown-order" };

      const order = orderSnap.data()!;
      // "refunded" is terminal too: a redelivered creation event for an order
      // whose money went back must not re-grant the days.
      if (order.status === "completed" || order.status === "refunded") {
        return { kind: "duplicate" };
      }
      if (order.uid !== uid || order.plan !== plan) {
        return { kind: "order-mismatch", orderUid: order.uid, orderPlan: order.plan };
      }

      // Reject a paid variant that isn't the one this order was created for,
      // so a misconfigured variant can't grant full Pro. Fail closed when
      // either side is missing: create-order always records lsVariantId, and
      // a real LS payload always names what was bought.
      if (
        typeof order.lsVariantId !== "string" ||
        paidVariant == null ||
        String(paidVariant) !== String(order.lsVariantId)
      ) {
        return {
          kind: "variant-mismatch",
          expected: typeof order.lsVariantId === "string" ? order.lsVariantId : "(unset)",
          paid: paidVariant ?? null,
        };
      }

      // Amount check. Plans are priced in UZS; convert roughly to USD for the
      // LS checkout. Fail closed below 50% of expected — and on an order whose
      // total is missing or zero (a 100%-off coupon is not a sale we made) —
      // ops can re-grant manually. Subscriptions carry no `total`, so the
      // check applies to orders, where the money actually moves.
      if (eventName === "order_created") {
        const expectedUsdApprox = Math.round(planInfo(plan).amount / UZS_PER_USD);
        const paidUsd = typeof totalCents === "number" ? totalCents / 100 : 0;
        if (expectedUsdApprox > 0 && paidUsd < expectedUsdApprox * 0.5) {
          return { kind: "underpaid", paidUsd, expectedUsdApprox };
        }
      }

      const expiresAt = await activateSubscriptionInTx(tx, uid, plan, "lemonsqueezy");
      tx.update(orderRef, {
        status: "completed",
        provider: "lemonsqueezy",
        completedAt: new Date().toISOString(),
        proExpiresAt: expiresAt,
        lsEvent: eventName,
      });
      return { kind: "activated", expiresAt };
    });

    switch (outcome.kind) {
      case "unknown-order":
        console.error("LS webhook: unknown order_id", orderId);
        return NextResponse.json({ error: "Unknown order" }, { status: 400 });
      case "duplicate":
        return NextResponse.json({ ok: true, duplicate: true });
      case "order-mismatch":
        console.error("LS webhook: custom_data mismatch order", {
          orderId,
          orderUid: outcome.orderUid,
          orderPlan: outcome.orderPlan,
          uid,
          plan,
        });
        return NextResponse.json({ error: "Order mismatch" }, { status: 400 });
      case "variant-mismatch":
        console.error("LS webhook: variant mismatch — refusing activation", {
          orderId,
          expected: outcome.expected,
          paid: outcome.paid,
        });
        return NextResponse.json({ error: "Variant mismatch" }, { status: 400 });
      case "underpaid":
        console.error("LS webhook: paid amount too low — refusing activation", {
          plan,
          paidUsd: outcome.paidUsd,
          expectedUsdApprox: outcome.expectedUsdApprox,
          orderId,
        });
        return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
      case "activated":
        // Referral stamp, invite reward and the revenue event — all after the
        // money transaction has committed, none of them able to fail it.
        onProActivated(uid, {
          plan,
          source: "lemonsqueezy",
          amountSom: planInfo(plan).amount,
        });
        return NextResponse.json({ ok: true, expiresAt: outcome.expiresAt });
    }
  } catch (e) {
    return apiError(e, "Activation failed");
  }
}
