import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { getTeacherDashboard } from "@/lib/referrals/server";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/referrals/mine
 * Active teachers get full dashboard. Non-partners get { isPartner: false }
 * (200) so the client can show a what-if earnings hook.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "referrals.mine",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const dash = await getTeacherDashboard(user.uid);
    if (!dash) {
      return NextResponse.json({ isPartner: false });
    }

    const { partner, students, earnings } = dash;

    return NextResponse.json({
      isPartner: true,
      code: partner.code,
      tier: partner.tier,
      commissionPct: partner.commissionPct,
      discountPct: partner.discountPct,
      displayName: partner.displayName,
      sharePath: `/pricing?ref=${encodeURIComponent(partner.code)}`,
      earnings,
      stats: {
        total: earnings.joinedCount,
        bought: earnings.boughtCount,
        pro: earnings.activeProCount,
        free: earnings.joinedCount - earnings.boughtCount,
      },
      students,
    });
  } catch (e) {
    return apiError(e, "Could not load teacher referrals");
  }
}
