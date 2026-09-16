import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { getMajorDetail } from "@/lib/content/majors";
import type { MajorDetailResponse } from "@/lib/majors/detail-wire";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

/**
 * One major's researched half — earnings, graduate employment and automation
 * exposure, each figure carrying the page it was read off.
 *
 * A route rather than props on `/majors`, and this is the whole reason it
 * exists: the page is one static document holding all 85 plates, so resolving
 * the research on the server would put every researched answer for every major
 * into the HTML of a page where a reader opens one. It is fetched when a plate
 * is opened, which is also the only moment anybody can read it.
 *
 * `public`, because the answer depends on the id and on nothing about the
 * caller — no session is read here and nothing is gated. That makes it
 * CDN-cacheable, so the second reader to open a plate pays no function at all.
 *
 * A major with nothing researched yet answers `{ detail: null }` and **200**,
 * not 404: the id is a real plate, the research simply has not reached it, and
 * the panel prints that difference. A 404 would send the client's error path
 * down a route that means "this major does not exist".
 */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const limited = await checkRateLimit(callerKey(req), {
    scope: "majors.detail",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const detail = await getMajorDetail(id);
    const body: MajorDetailResponse = { detail };
    return NextResponse.json(body, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    return apiError(error, "Could not load this major");
  }
}
