import { NextResponse } from "next/server";
import { getDrillById } from "@/data/drills/queries";
import { forClientDrill } from "@/lib/drill-client";
import { canAccessDrill } from "@/lib/pro/drills";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiBadRequest, apiError, apiForbidden, apiNotFound } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/drills/item?id=… — one client-safe drill (no answers/transcript).
 * Used when the list page only has lightweight cards and the user opens a drill.
 * Free sample drills are open; paid drills require Pro (server-enforced).
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "drills.item",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id || id.length > 200) {
    return apiBadRequest("Missing id");
  }

  try {
    const access = await canAccessDrill(id);
    if (!access.found) return apiNotFound();
    if (!access.allowed) return apiForbidden("Pro required");

    const drill = await getDrillById(id);
    if (!drill) return apiNotFound();
    return NextResponse.json(
      { drill: forClientDrill(drill) },
      {
        headers: {
          // no-cache so admin map/diagram uploads show up on the next open/reload
          // (overrides live in Firestore and are merged in getDrillById).
          "Cache-Control": "private, no-cache",
        },
      },
    );
  } catch (err) {
    return apiError(err, "Could not load drill");
  }
}
