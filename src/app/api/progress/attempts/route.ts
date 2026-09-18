import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  ATTEMPTS_PAGE_SIZE,
  getAttemptCounts,
  getAttemptsPage,
  parseModule,
} from "@/lib/progress/attempts";

export const dynamic = "force-dynamic";

// GET /api/progress/attempts?module=reading&cursor=<completed_at>&dir=next|prev
//
// Pagination and tab switches for /progress. The *first* page is rendered by
// the server component, so this route only ever serves a reader who has moved
// off it. Both halves run the same queries (`src/lib/progress/attempts.ts`) —
// neither path scans the collection.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "progress.attempts",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(req.url);
  const mod = parseModule(url.searchParams.get("module"));
  const cursor = url.searchParams.get("cursor");
  const dir = url.searchParams.get("dir") === "prev" ? "prev" : "next";

  try {
    // ?counts=1 → tab badge counts only. The client caches these separately so
    // pagination clicks don't re-pay for them.
    if (url.searchParams.get("counts") === "1") {
      return NextResponse.json({
        counts: await getAttemptCounts(user.uid),
        pageSize: ATTEMPTS_PAGE_SIZE,
      });
    }

    return NextResponse.json(await getAttemptsPage(user.uid, mod, cursor, dir));
  } catch (error) {
    return apiError(error, "Could not load attempts");
  }
}
