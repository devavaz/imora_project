import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { PLANS, isPlanId } from "@/lib/payments";
import { applyReferralDiscount } from "@/lib/referrals/codes";
import { activeSale, saleDiscountPct } from "@/lib/sale";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// POST /api/payments/create-order
// Body: { plan: "1month" | "3month" | "6month" | "12month" } — plans on sale
// only; a retired id is a 400 here, though the webhook still honours orders
// created for it before it came off sale.
// Returns: { url: string } — LemonSqueezy checkout redirect
// Manual UzCard transfer is handled client-side (no order required).
export async function POST(req: Request) {
  const user = await getUser({ checkRevoked: true });
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "payments.create",
    limit: 5,
    windowMs: 60_000,
    // Shared: mints payment orders.
    shared: true,
  });
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const plan = body?.plan;

    if (!isPlanId(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    // Server decides the sale — the client never gets to name a discount.
    // LemonSqueezy variant prices are fixed in their dashboard, so the card
    // charge stays at list price; the sale price is the UzCard transfer amount
    // (the modal says so) and is recorded here for ops.
    const sale = activeSale();
    const salePct = saleDiscountPct();
    const { amount } = PLANS[plan];
    const saleAmount =
      salePct > 0 ? applyReferralDiscount(amount, salePct).totalPrice : null;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz";

    // One variant per plan. The fallbacks are older names for the *same* plan
    // (LS_VARIANT_YEARLY has always meant the 6-month variant, despite the
    // name); 12month has none, so an unset LS_VARIANT_12MONTH fails here
    // rather than charging another plan's price.
    const variantId =
      plan === "1month"
        ? (process.env.LS_VARIANT_1MONTH ?? process.env.LS_VARIANT_MONTHLY)
        : plan === "3month"
          ? (process.env.LS_VARIANT_3MONTH ?? process.env.LS_VARIANT_FIVEMONTH)
          : plan === "6month"
            ? (process.env.LS_VARIANT_6MONTH ?? process.env.LS_VARIANT_YEARLY)
            : process.env.LS_VARIANT_12MONTH;

    if (!variantId) {
      console.error(
        `create-order: LS_VARIANT_${plan.toUpperCase()} is not set — no card checkout for ${plan}`,
      );
      return NextResponse.json(
        { error: "Card checkout is not available for this plan yet" },
        { status: 503 },
      );
    }

    // Snapshot any teacher referral already on the profile (for ops / future coupons).
    const profileSnap = await db.collection("profiles").doc(user.uid).get();
    const profile = profileSnap.exists ? profileSnap.data() : null;
    const promoCode =
      typeof profile?.promoCode === "string" ? profile.promoCode : null;

    const orderRef = db.collection("payment_orders").doc();
    await orderRef.set({
      uid: user.uid,
      plan,
      amount,
      lsVariantId: variantId,
      provider: "lemonsqueezy",
      status: "pending",
      promoCode,
      saleId: sale?.id ?? null,
      salePct,
      saleAmount,
      createdAt: new Date().toISOString(),
    });

    const params = new URLSearchParams({
      "checkout[custom][uid]": user.uid,
      "checkout[custom][plan]": plan,
      "checkout[custom][order_id]": orderRef.id,
      "checkout[success_url]": `${appUrl}/pricing?paid=1`,
    });

    const store = process.env.LEMONSQUEEZY_STORE || "imora";
    const url = `https://${store}.lemonsqueezy.com/checkout/buy/${variantId}?${params.toString()}`;
    return NextResponse.json({ url, orderId: orderRef.id });
  } catch (e) {
    return apiError(e, "Could not start checkout");
  }
}
