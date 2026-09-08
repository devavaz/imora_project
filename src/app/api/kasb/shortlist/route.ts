import { NextResponse } from "next/server";

import { getUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import { sanitizeIntentMap } from "@/lib/kasb/intent-core";
import { resolveShortlist, shortlistCount } from "@/lib/kasb/shortlist";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/kasb/shortlist — the jobs this reader marked, resolved to names.
 *
 * One document read and a lookup in a map built once per instance: the marks
 * are already on the profile, so there is no new column and no query. Same
 * shape as `/api/drills/accuracy`, and fetched by the dashboard after paint for
 * the same reason — the card is worth a round trip, the front door is not.
 *
 * The reader's saved ids never leave the server here. Sending them up from the
 * device and asking for names back would work, but it would also let anyone
 * enumerate the corpus through this route; reading the profile means the answer
 * is only ever about the account asking.
 *
 * `private` + `Vary: Cookie`: this is one person's shelf, and a shared cache
 * holding it would hand it to the next visitor on the same node.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "kasb.shortlist",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await db.collection("profiles").doc(user.uid).get();
    const intents = sanitizeIntentMap(snap.exists ? snap.data()?.kasbIntent : null);

    return NextResponse.json(
      { jobs: resolveShortlist(intents), total: shortlistCount(intents) },
      {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
          Vary: "Cookie",
        },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load your shortlist");
  }
}
