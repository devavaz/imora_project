import { NextResponse } from "next/server";

import { getCambridgeTest } from "@/data/cambridge/queries";
import { forClientExam } from "@/lib/exam-client";
import { canAccessTestPack } from "@/lib/pro/server";
import { apiBadRequest, apiError, apiForbidden, apiNotFound } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/exams/content?book=<bookId>&test=<n>
 *
 * The body of a **paid** Cambridge test, for the exam pages under
 * `/tests/(exam)`. Those pages are statically generated per book/test so a
 * visit costs no server render; a static page is the same bytes for every
 * visitor, so a paid pack's page ships without its content and fetches it
 * here, behind the same `canAccessTestPack` gate the page used to run on every
 * request. Free packs never call this — their content is in the static page.
 *
 * Returns the test through `forClientExam`: answer keys, per-item answers,
 * evidence and listening transcripts stay server-side until
 * `POST /api/exams/submit`, exactly as the page payload did.
 *
 * `private, no-store`: the answer depends on the session cookie, so neither a
 * CDN nor the browser may keep a copy another account could be served.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const bookId = url.searchParams.get("book");
  const testNumber = Number(url.searchParams.get("test"));
  if (!bookId || !Number.isFinite(testNumber) || testNumber < 1) {
    return apiBadRequest("Invalid book/test");
  }

  try {
    // Gate first — a locked pack never pays for the test read.
    const access = await canAccessTestPack(bookId, testNumber);
    if (!access.allowed) return apiForbidden("Pro required");

    const data = await getCambridgeTest(bookId, testNumber);
    if (!data) return apiNotFound("Test not found");

    return NextResponse.json(
      { test: forClientExam(data) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return apiError(err, "Could not load this test");
  }
}
