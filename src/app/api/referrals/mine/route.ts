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

    /**
     * The wire shape is written out field by field, and `studentUid` is not
     * one of them. A Telegram sign-in has `uid = telegram:<id>`, so shipping
     * the uid would hand a teacher the
     * Telegram account id of every learner who used their code — enough to
     * message them directly, off-platform, forever. Nothing on the dashboard
     * addresses a student by id; the rows are read by name and status.
     */
    const safeStudents = students.map((s) => ({
      displayName: s.displayName,
      joinedAt: s.joinedAt,
      isPro: s.isPro,
      hasPurchased: s.hasPurchased,
      convertedToProAt: s.convertedToProAt,
      code: s.code,
      proPlan: s.proPlan,
      planLabel: s.planLabel,
      paidAmountSom: s.paidAmountSom,
      commissionSom: s.commissionSom,
      proExpiresAt: s.proExpiresAt,
    }));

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
      students: safeStudents,
    });
  } catch (e) {
    return apiError(e, "Could not load teacher referrals");
  }
}
