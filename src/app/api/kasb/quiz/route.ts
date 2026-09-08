import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { decodeAnswers } from "@/lib/kasb/quiz-core";
import { matchJobs } from "@/lib/kasb/quiz-match";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/kasb/quiz?j=<code> — the jobs behind a set of quiz answers.
 *
 * **Public, and deliberately so.** This is the top of the funnel: the reader
 * has been on the site for two minutes, has no account, and is one tap from
 * their result. A session check here would put a login wall between someone
 * and the only thing they came for.
 *
 * The answers travel as the code in the URL, which makes the response a pure
 * function of its address — so it caches at the edge like a static file, a
 * forwarded link costs nothing to serve, and there is no row anywhere holding
 * what a stranger said about themselves. Nothing about the caller is read, so
 * there is nothing here worth varying on.
 *
 * The corpus stays on this side of the wire. Resolving these six ids in the
 * browser would mean shipping 51 field modules with every researched answer
 * merged in — the mistake `lib/kasb/shortlist.ts` exists to avoid.
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "kasb.quiz",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const code = new URL(req.url).searchParams.get("j");
  const answers = decodeAnswers(code);
  if (!answers) {
    // A code this route did not write — hand-edited, truncated by a chat app,
    // or from a deck that has since changed shape. The client's move is to
    // start the quiz, not to retry, so say which it is.
    return NextResponse.json(
      { error: "Invalid quiz code", code: "BAD_CODE" },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(matchJobs(answers), {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    return apiError(error, "Could not read your result");
  }
}
