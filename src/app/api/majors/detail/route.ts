import { NextResponse } from "next/server";

import { MAJORS } from "@/data/majors/majors";
import { apiError } from "@/lib/api-error";
import { getUser } from "@/lib/auth-server";
import { getMajorDetail } from "@/lib/content/majors";
import type { MajorDetailResponse } from "@/lib/majors/detail-wire";
import { isMajorClusterFree } from "@/lib/pro/majors";
import { getUserIsPro } from "@/lib/pro/session";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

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
 * The researched half is the paid half of a major reading. The ICT cluster is
 * the stable free sample; every other cluster requires Pro. This check lives
 * here, not only in the panel, so paid research never reaches a free browser.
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

  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
    scope: "majors.detail",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const major = MAJORS.find((row) => row.id === id);
    if (!major) {
      const body: MajorDetailResponse = { detail: null };
      return NextResponse.json(body, { status: 200 });
    }

    const allowed =
      isMajorClusterFree(major.cluster) || (user ? await getUserIsPro(user.uid) : false);
    if (!allowed) {
      return NextResponse.json(
        { error: "This major reading is included with Imora Pro.", code: "PRO_ONLY" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const detail = await getMajorDetail(id);
    const body: MajorDetailResponse = { detail };
    return NextResponse.json(body, {
      headers: {
        "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    return apiError(error, "Could not load this major");
  }
}
