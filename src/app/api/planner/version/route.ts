import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { planStamp } from "@/lib/planner/stamp";

export const dynamic = "force-dynamic";

/**
 * GET /api/planner/version — when the signed-in user's plan last changed.
 *
 * The cheap half of cross-device sync. Today's Route is optimistic on both the
 * web and the phone, so a tick is instant on the device that made it; what the
 * *other* device needs is a signal that something moved. This is that signal,
 * and it is deliberately not a socket: Vercel's runtime cannot hold a
 * connection open without holding a function invocation open with it, which is
 * a lot of billing to move one boolean. Instead each client asks this route on
 * focus / foreground — the moment a reader actually looks at the screen — and
 * refetches the full plan only when the stamp differs from the copy it holds.
 * The web also asks on a short interval while its tab is visible (see
 * `plan-sync.ts`), which is what the roomy limit below is sized for.
 *
 * One indexed row, a ~40-byte body, no cache.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  // Roomier than planner.get on purpose: this is the call that is allowed to be
  // made often. It still cannot be used to read the plan itself.
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.version",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const doc = await db.collection("study_plans").doc(user.uid).get();
    const updatedAt = doc.exists ? planStamp(doc.data() as Record<string, unknown>) : null;
    const etag = updatedAt ?? 'empty';
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json(
      { updatedAt },
      { headers: { ETag: etag, "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error, "Could not read plan version");
  }
}
