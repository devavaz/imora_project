import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getHomePayload, toPlainHomePayload } from "@/lib/home-data";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// ─── GET /api/home ────────────────────────────────────────────────────────────
// Single dashboard payload. Shared loader: src/lib/home-data.ts (also used by /home RSC).
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "home.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const payload = toPlainHomePayload(await getHomePayload(user));
    return NextResponse.json(payload, {
      headers: {
        // Must not cache — plan ticks and skill bands are session-fresh after each submit.
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error, "Could not load home");
  }
}
