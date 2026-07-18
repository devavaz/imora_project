import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  getStudentReferralState,
  getTeacherPartner,
} from "@/lib/referrals/server";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/referrals/me
 * Current user's referral state (student code applied + teacher partner flag).
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "referrals.me",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const [student, partner] = await Promise.all([
      getStudentReferralState(user.uid),
      getTeacherPartner(user.uid),
    ]);

    return NextResponse.json({
      applied: student?.code
        ? {
            code: student.code,
            discountPct: student.discountPct,
            teacherDisplayName: student.teacherDisplayName,
          }
        : null,
      isPartner: Boolean(partner && partner.status === "active"),
      partnerCode: partner?.status === "active" ? partner.code : null,
    });
  } catch (e) {
    return apiError(e, "Could not load referral state");
  }
}
