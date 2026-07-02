import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { activateSubscription, type PlanId } from "@/lib/payments";

export const dynamic = "force-dynamic";

function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

// POST /api/payments/lemonsqueezy — LemonSqueezy webhook
//
// Events handled:
//   order_created       — one-time purchase completed → activate Pro
//   subscription_created — recurring plan activated   → activate Pro
//
// Custom data passed at checkout:
//   uid      — Firebase user ID
//   plan     — "monthly" | "biannual"
//   order_id — our payment_orders doc ID (optional, for one-time flow)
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

  const eventName = (payload.meta as Record<string, unknown>)?.event_name as string;
  const customData = (payload.meta as Record<string, unknown>)?.custom_data as Record<string, string> | undefined;

  const uid = customData?.uid;
  const plan = customData?.plan as PlanId | undefined;
  const orderId = customData?.order_id;

  if (!uid || !plan) {
    // Not our event (e.g. test ping) — acknowledge and ignore
    return NextResponse.json({ ok: true });
  }

  if (eventName === "order_created" || eventName === "subscription_created") {
    try {
      const expiresAt = await activateSubscription(uid, plan);

      if (orderId) {
        await adminDb.collection("payment_orders").doc(orderId).update({
          status: "completed",
          provider: "lemonsqueezy",
          completedAt: new Date().toISOString(),
          proExpiresAt: expiresAt,
        });
      }
    } catch (e) {
      console.error("LS webhook activation failed:", e);
      return NextResponse.json({ error: "Activation failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
