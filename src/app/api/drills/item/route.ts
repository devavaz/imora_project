import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { forClientDrill } from "@/lib/drill-client";
import { isRetryableDbError } from "@/lib/db/client";
import { canAccessDrill } from "@/lib/pro/drills";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  apiBadRequest,
  apiError,
  apiForbidden,
  apiNotFound,
  apiUnavailable,
} from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/drills/item?id=… — one client-safe drill (no answers/transcript).
 * Used when the list page only has lightweight cards and the user opens a drill.
 * Free sample drills are open; paid drills require Pro (server-enforced).
 */
export async function GET(req: Request) {
  // Keyed to the account when there is one. Keyed to the IP for everybody, a
  // computer room, an office or a carrier NAT is one caller: sixty drill opens
  // a minute shared between every learner behind that address, and the reader
  // who trips it sees a drill that will not load. The cookie check is offline
  // and deduped per request, and the Pro gate below reads the session anyway.
  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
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
    if (access.degraded) {
      return apiUnavailable("Could not check your access just now — try again");
    }
    if (!access.allowed) return apiForbidden("Pro required");

    // Already loaded by the gate — see `DrillAccess.drill`.
    const drill = access.drill;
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
    // Same reasoning as `/api/drills/submit`: a database blip is this server,
    // now, not a drill that does not exist.
    if (isRetryableDbError(err)) {
      return apiError(err, "Could not reach the database — try again", 503);
    }
    return apiError(err, "Could not load drill");
  }
}
