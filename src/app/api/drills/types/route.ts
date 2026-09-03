import { NextResponse } from "next/server";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * The drill catalogues — which question types exist, per skill.
 *
 * `DRILL_TYPES` is already the shared declaration (`lib/drills-wire.ts`,
 * mirrored into the phone app as `@shared/drills-wire`), so this route is not
 * a new source of truth. It is the third *reader* of the one that exists: the
 * website imports it, the phone app mirrors it at build time, and the Mini App
 * — which bakes no content at all — asks for it here.
 *
 * Public and cacheable, because it is a list of question-type names. Nothing
 * about it is per-account, and the answer key it eventually leads to is
 * guarded where it lives, in `/api/drills/item` and `/submit`.
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "drills.types",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  return NextResponse.json(
    { reading: DRILL_TYPES, listening: LISTENING_DRILL_TYPES },
    {
      headers: {
        // It changes when the catalogue does, which is a deploy.
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
