import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { claimInvite } from "@/lib/invites/server";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * POST /api/invites/claim  body: { code: string }
 *
 * Grants Pro time, so it is rate-limited hard: the claim itself is one per
 * account forever, but a wrong code costs nothing to retry and six characters
 * is a small enough space that an unthrottled endpoint is a code oracle.
 */
export async function POST(req: Request) {
  const user = await getUser({ checkRevoked: true });
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "invites.claim",
    limit: 5,
    windowMs: 60_000,
    // Shared: a claim grants Pro days, which is the invite economy's payout.
    shared: true,
  });
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code : "";
    const result = await claimInvite({ invitedUid: user.uid, rawCode: code });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({
      ok: true,
      code: result.code,
      trialGranted: result.trialGranted,
      trialSkipped: result.trialSkipped ?? null,
      trialDays: result.trialDays,
      proExpiresAt: result.proExpiresAt,
      alreadyClaimed: result.alreadyClaimed,
    });
  } catch (e) {
    return apiError(e, "Could not use that invite code");
  }
}
