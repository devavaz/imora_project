import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { PLANS, isPlanId, type PlanId } from "@/lib/payments";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// POST /api/payments/create-order
// Body: { plan: "1month" | "3month" | "6month" }
// Returns: { url: string } — LemonSqueezy checkout redirect
// Manual UzCard transfer is handled client-side (no order required).
export async function POST(req: Request) {
  const user = await getUser({ checkRevoked: true });
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "payments.create",
    limit: 5,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const plan = body?.plan;

    if (!isPlanId(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const { amount } = PLANS[plan as PlanId];
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://get9.uz";

    const variantId =
      plan === "1month"
        ? (process.env.LS_VARIANT_1MONTH ?? process.env.LS_VARIANT_MONTHLY)
        : plan === "3month"
          ? (process.env.LS_VARIANT_3MONTH ?? process.env.LS_VARIANT_FIVEMONTH)
          : (process.env.LS_VARIANT_6MONTH ?? process.env.LS_VARIANT_YEARLY);

    if (!variantId) {
      return NextResponse.json(
        { error: "Card checkout is not configured yet" },
        { status: 503 },
      );
    }

    // Snapshot any teacher referral already on the profile (for ops / future coupons).
    const profileSnap = await adminDb.collection("profiles").doc(user.uid).get();
    const profile = profileSnap.exists ? profileSnap.data() : null;
    const promoCode =
      typeof profile?.promoCode === "string" ? profile.promoCode : null;

    const orderRef = adminDb.collection("payment_orders").doc();
    await orderRef.set({
      uid: user.uid,
      plan,
      amount,
      provider: "lemonsqueezy",
      status: "pending",
      promoCode,
      createdAt: new Date().toISOString(),
    });

    const params = new URLSearchParams({
      "checkout[custom][uid]": user.uid,
      "checkout[custom][plan]": plan,
      "checkout[custom][order_id]": orderRef.id,
      "checkout[success_url]": `${appUrl}/pricing?paid=1`,
    });

    const url = `https://store.lemonsqueezy.com/buy/${variantId}?${params.toString()}`;
    return NextResponse.json({ url, orderId: orderRef.id });
  } catch (e) {
    return apiError(e, "Could not start checkout");
  }
}
