import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { PLANS, type PlanId } from "@/lib/payments";

export const dynamic = "force-dynamic";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

// POST /api/payments/create-order
// Body: { plan: "monthly" | "biannual", provider: "click" | "lemonsqueezy" }
// Returns: { url: string } — redirect the user to the payment page
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = checkRateLimit(callerKey(req, user.uid), {
    scope: "payments.create",
    limit: 5,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const body = await req.json();
  const plan = body?.plan as string;
  const provider: "click" | "lemonsqueezy" = body?.provider === "lemonsqueezy" ? "lemonsqueezy" : "click";

  if (!(plan in PLANS)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  const { amount } = PLANS[plan as PlanId];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://get9.uz";

  // Record the pending order
  const orderRef = adminDb.collection("payment_orders").doc();
  await orderRef.set({
    uid: user.uid,
    plan,
    amount,
    provider,
    status: "pending",
    createdAt: new Date().toISOString(),
  });

  let url: string;

  if (provider === "lemonsqueezy") {
    // LemonSqueezy hosted checkout. Variant IDs are set per plan in env.
    const variantId =
      plan === "monthly"
        ? process.env.LS_VARIANT_MONTHLY
        : process.env.LS_VARIANT_BIANNUAL;

    if (!variantId) {
      return NextResponse.json({ error: "LemonSqueezy not configured" }, { status: 503 });
    }

    // Pass uid, plan, and order_id as custom data so the webhook can activate the right user
    const params = new URLSearchParams({
      "checkout[custom][uid]": user.uid,
      "checkout[custom][plan]": plan,
      "checkout[custom][order_id]": orderRef.id,
      "checkout[success_url]": `${appUrl}/pricing?paid=1`,
    });

    url = `https://store.lemonsqueezy.com/buy/${variantId}?${params.toString()}`;
  } else {
    // Click hosted checkout
    const returnUrl = `${appUrl}/pricing?paid=1`;
    url =
      `https://my.click.uz/services/pay` +
      `?service_id=${process.env.CLICK_SERVICE_ID}` +
      `&merchant_id=${process.env.CLICK_MERCHANT_ID}` +
      `&amount=${amount}` +
      `&transaction_param=${orderRef.id}` +
      `&return_url=${encodeURIComponent(returnUrl)}`;
  }

  return NextResponse.json({ url });
}
