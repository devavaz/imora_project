import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { getInviteSummary } from "@/lib/invites/server";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/invites/me — this account's code, share link and reward tally.
 * Minting is lazy, so the first call is what creates the code.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "invites.me",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    return NextResponse.json(await getInviteSummary(user.uid));
  } catch (e) {
    return apiError(e, "Could not load your invite link");
  }
}
