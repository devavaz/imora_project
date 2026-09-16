import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { applyReferralToStudent } from "@/lib/referrals/server";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/** POST /api/referrals/apply  body: { code: string } */
export async function POST(req: Request) {
  const user = await getUser({ checkRevoked: true });
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "referrals.apply",
    limit: 8,
    windowMs: 60_000,
    // Shared: attaches a discount, so a guessed code costs real money.
    shared: true,
  });
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code : "";
    const result = await applyReferralToStudent({
      studentUid: user.uid,
      rawCode: code,
      studentDisplayName: user.name || user.email || undefined,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      code: result.code,
      discountPct: result.discountPct,
      teacherDisplayName: result.teacherDisplayName,
      alreadyApplied: result.alreadyApplied,
    });
  } catch (e) {
    return apiError(e, "Could not apply referral code");
  }
}
