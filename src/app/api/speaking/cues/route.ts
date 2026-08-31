import { NextResponse } from "next/server";
import { loadPart2Cues } from "@/lib/speaking/load-cues";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/speaking/cues — Part 2 cue cards from Cambridge catalog (Firestore).
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "speaking.cues",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const { cues, source } = await loadPart2Cues();
    return NextResponse.json(
      { cues, source, count: cues.length },
      {
        headers: {
          // Catalog changes only on re-seed
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch (err) {
    return apiError(err, "Could not load cues");
  }
}
