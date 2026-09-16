import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { isAdminUser } from "@/lib/admin";
import { isAdminGrantPlan, onProActivated } from "@/lib/payments";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Settle the consequences of a Pro activation performed by get9admin.
 *
 * The admin app writes the profile itself — it has its own `payments.ts`
 * against the same Neon store — but the three things that must follow an
 * activation (teacher referral conversion, the inviter's reward days, the
 * revenue event) all live here, in `onProActivated`. Duplicating them there
 * would put the invite economy in two codebases that drift.
 *
 * Manual UzCard transfers are the majority of real payments, so without this
 * hook the funnel would show almost no conversions and every invite reward
 * would go unpaid.
 *
 * Auth: an admin session cookie, or a bearer secret — but **not the same set
 * of secrets `/api/admin/invalidate-content` takes**, which is where this
 * function was copied from and what made it wrong. That route busts a cache;
 * this one mints 30 days of Pro for an arbitrary uid, pays an inviter's
 * reward and writes a `payment_confirmed` revenue event. They are not the same
 * privilege and must not share a key with a third party:
 *
 * - **`CRON_SECRET` is refused here.** It lives at cron-job.org, an external
 *   scheduler that has no business granting Pro. It is a timer's key.
 * - `ADMIN_SECRET` is the intended credential. `CONTENT_CACHE_SECRET` is still
 *   accepted because it is what get9admin sends today; give that app an
 *   `ADMIN_SECRET` and this entry can go, which is a one-line change on both
 *   sides.
 *
 * Compared in constant time, and rate limited — `secrets.includes(token)`
 * leaks length and prefix through timing, and an unlimited endpoint lets a
 * guess be retried as fast as the network allows.
 *
 * Body: { uid, plan, source?, amountSom? }
 */
function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  // `timingSafeEqual` throws on a length mismatch, which is itself the leak it
  // exists to prevent — so compare lengths without branching on the result.
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

function bearerOk(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return false;
  const token = m[1].trim();
  if (!token) return false;
  const secrets = [
    process.env.ADMIN_SECRET,
    process.env.CONTENT_CACHE_SECRET,
    process.env.NODE_ENV === "development" ? process.env.ADMIN_PASSWORD : undefined,
  ].filter((s): s is string => !!s && s.length > 0);
  // Every candidate is compared, so the work done does not depend on which one
  // matched or on how many were configured.
  let ok = false;
  for (const secret of secrets) ok = sameSecret(secret, token) || ok;
  return ok;
}

export async function POST(req: NextRequest) {
  // Before the auth check, so a wrong token cannot be retried at speed.
  const limited = await checkRateLimit(callerKey(req), {
    scope: "admin.pro-activated",
    limit: 30,
    windowMs: 60_000,
    // Shared: the only guard on guessing the bearer secret, and what it opens
    // is a Pro grant plus the invite payouts that settle behind it.
    shared: true,
  });
  if (limited) return limited;

  const sessionUser = await getUser();
  if (!isAdminUser(sessionUser) && !bearerOk(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    uid?: unknown;
    plan?: unknown;
    source?: unknown;
    amountSom?: unknown;
  };

  const uid = typeof body.uid === "string" ? body.uid.trim() : "";
  if (!uid) return NextResponse.json({ error: "uid required" }, { status: 400 });
  if (!isAdminGrantPlan(body.plan)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  // "manual" is the honest default here: the admin console is where a UzCard
  // transfer gets turned into Pro, and that is a real sale. A comped account
  // is marked "admin" by the caller so it stays out of the revenue numbers.
  const source = body.source === "admin" ? "admin" : "manual";
  const amountSom =
    typeof body.amountSom === "number" && Number.isFinite(body.amountSom)
      ? body.amountSom
      : undefined;

  onProActivated(uid, { plan: body.plan, source, amountSom });

  return NextResponse.json({ ok: true });
}
