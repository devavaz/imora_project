import { NextResponse } from "next/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { validateReferralCodePublic } from "@/lib/referrals/server";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/** GET /api/referrals/validate?code=DILNOZA — public, for pricing UI. */
export async function GET(req: Request) {
  // Tight public limit — code probing is the main abuse vector.
  const limited = await checkRateLimit(callerKey(req), {
    scope: "referrals.validate",
    limit: 15,
    windowMs: 60_000,
    // Shared: public and unauthenticated, so this is the wall against
    // enumerating teacher codes for their discounts.
    shared: true,
  });
  if (limited) return limited;

  try {
    const code = new URL(req.url).searchParams.get("code") ?? "";
    const result = await validateReferralCodePublic(code);
    if (!result) {
      // Uniform error — do not reveal whether code exists but is paused/pending.
      return NextResponse.json({ valid: false, error: "Invalid code" }, { status: 404 });
    }
    // Minimal payload only (no teacher name / tier).
    return NextResponse.json({
      valid: true,
      code: result.code,
      discountPct: result.discountPct,
    });
  } catch (e) {
    return apiError(e, "Could not validate code");
  }
}
