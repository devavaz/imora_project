import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { activateSubscription, isPlanId, PLANS, type PlanId } from "@/lib/payments";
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

// POST /api/payments/lemonsqueezy — LemonSqueezy webhook
//
// Events: order_created | subscription_created
// Custom data from create-order: uid, plan, order_id
//
// Best practices:
// - HMAC verification with timing-safe compare
// - Validate plan against PLANS
// - Idempotent order status (skip if already completed)
// - Activate Pro in a transaction (see activateSubscription)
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

  if (!uid || !isPlanId(planRaw)) {
    // Not our checkout (or test ping) — acknowledge so LS doesn't retry forever.
    return NextResponse.json({ ok: true });
  }
  const plan: PlanId = planRaw;

  if (eventName !== "order_created" && eventName !== "subscription_created") {
    return NextResponse.json({ ok: true });
  }

  try {
    // Prefer our order record when present — verifies uid/plan and prevents
    // double activation on webhook retries.
    if (orderId) {
      const orderRef = adminDb.collection("payment_orders").doc(orderId);
      const orderSnap = await orderRef.get();
      if (!orderSnap.exists) {
        console.error("LS webhook: unknown order_id", orderId);
        return NextResponse.json({ error: "Unknown order" }, { status: 400 });
      }
      const order = orderSnap.data()!;
      if (order.status === "completed") {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      if (order.uid !== uid || order.plan !== plan) {
        console.error("LS webhook: custom_data mismatch order", {
          orderId,
          orderUid: order.uid,
          orderPlan: order.plan,
          uid,
          plan,
        });
        return NextResponse.json({ error: "Order mismatch" }, { status: 400 });
      }
      // Amount check when LS sends total (cents). Reject clearly underpaid
      // orders so a misconfigured variant can't grant full Pro.
      const attrs = (payload.data as { attributes?: Record<string, unknown> } | undefined)
        ?.attributes;
      const totalCents = attrs?.total;
      if (typeof totalCents === "number" && totalCents > 0) {
        const expectedUsdApprox = Math.round(PLANS[plan].amount / 12500);
        const paidUsd = totalCents / 100;
        // Plans are priced in UZS; convert roughly to USD for the LS checkout.
        // Fail closed below 50% of expected — ops can re-grant manually.
        if (expectedUsdApprox > 0 && paidUsd < expectedUsdApprox * 0.5) {
          console.error("LS webhook: paid amount too low — refusing activation", {
            plan,
            paidUsd,
            expectedUsdApprox,
            orderId,
          });
          return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
        }
      }

      const expiresAt = await activateSubscription(uid, plan, "lemonsqueezy");
      await orderRef.update({
        status: "completed",
        provider: "lemonsqueezy",
        completedAt: new Date().toISOString(),
        proExpiresAt: expiresAt,
        lsEvent: eventName,
      });
      return NextResponse.json({ ok: true, expiresAt });
    }

    // Fail closed without our create-order record — prevents spoofed custom_data
    // activations that never hit the pending payment_orders collection.
    console.error("LS webhook: missing order_id in custom_data", { uid, plan, eventName });
    return NextResponse.json({ error: "Missing order_id" }, { status: 400 });
  } catch (e) {
    return apiError(e, "Activation failed");
  }
}
