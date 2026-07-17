import { NextResponse } from "next/server";
import { getDrillById } from "@/data/drills/queries";
import { forClientDrill } from "@/lib/drill-client";
import { canAccessDrill } from "@/lib/pro/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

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
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  try {
    const access = await canAccessDrill(id);
    if (!access.found) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!access.allowed) {
      return NextResponse.json({ error: "Pro required" }, { status: 403 });
    }

    const drill = await getDrillById(id);
    if (!drill) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(
      { drill: forClientDrill(drill) },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
        },
      },
    );
  } catch (err) {
    console.error("drills.item failed:", err);
    return NextResponse.json({ error: "Could not load drill" }, { status: 500 });
  }
}
