import { NextResponse } from "next/server";

import { apiError, apiForbidden, apiNotFound } from "@/lib/api-error";
import { todayIso } from "@/lib/admission/university-deadline";
import { getUniversityListRows, getUniversitySources } from "@/lib/content/universities";
import { canUseProFeature } from "@/lib/pro/session";

export const dynamic = "force-dynamic";

/**
 * The Pro half of `/admission/universities`.
 *
 * - `GET` — every row, in the list shape (`toListRow`: no citations), plus the
 *   server's `today` for the deadline columns.
 * - `GET ?id=<row id>` — that one row's citations, for the dialog's "Sources".
 *
 * The page is static so a visit costs no server render and a re-open is
 * instant; a static page is the same bytes for everyone, so it carries only
 * the six-row free preview, and a Pro reader's browser fetches the rest here,
 * behind the same `canUseProFeature()` gate the page used to run on every
 * request. A free reader gets 403 and not one row.
 *
 * `private, max-age=300`: the browser may reuse the answer across reloads for
 * five minutes, a CDN may never keep it (it depends on the session cookie).
 * The client also puts the signed-in uid in the query string, so a browser
 * shared by two accounts never serves one of them the other's cached list.
 * Five minutes is also the longest a deadline override can take to reach a
 * reader who already has the list open in a tab.
 */
const HEADERS = { "Cache-Control": "private, max-age=300", Vary: "Cookie" };

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  try {
    // Gate first — a free reader never pays for the corpus read.
    if (!(await canUseProFeature())) return apiForbidden("The universities list is Pro");

    if (id) {
      const sources = await getUniversitySources(id);
      if (!sources) return apiNotFound("No such university");
      return NextResponse.json({ sources }, { headers: HEADERS });
    }

    const { rows, source } = await getUniversityListRows();
    return NextResponse.json(
      { rows, sample: source === "sample", today: todayIso() },
      { headers: HEADERS },
    );
  } catch (err) {
    return apiError(err, "Could not load the universities");
  }
}
