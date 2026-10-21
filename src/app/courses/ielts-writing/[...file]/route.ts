import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getUserIsPro } from "@/lib/pro/session";
import { pricingHref } from "@/lib/pro/return-path";
import {
  lessonAudioUrl,
  lessonCacheControl,
  lessonContentType,
  readLessonFile,
  resolveLessonPath,
} from "@/lib/content/varaq";

/**
 * The Varaq Writing book, served as Varaq built it:
 *
 *   /courses/ielts-writing/index.html           Varaq's own cover-and-contents page (Pro required)
 *   /courses/ielts-writing/ch01/index.html      a lesson (Pro required)
 *   /courses/ielts-writing/lib/engine.js        the lesson player
 *   /courses/ielts-writing/_next/static/…       the page's built JS and CSS
 *
 * There is no imora page here on purpose: the rail's "Writing Lessons" row
 * opens Varaq itself. `/courses/ielts-writing` redirects to `index.html`
 * (next.config.ts), and because the page and the lessons reach everything by
 * relative path the whole tree has to sit under this one mount —
 * `scripts/varaq/pull.mjs` explains why the files are not simply dropped in
 * `public/` (everything there is served to everyone; the book is for
 * signed-in students).
 *
 * The narration clips never reach here in production: `next.config.ts`
 * redirects `…/audio/<lang>/<clip>.mp3` to R2 at the edge. The `.mp3` branch
 * below is the same redirect for a dev server that lacks the env var.
 *
 * The book is Pro-only, with no free sample: a guest goes to sign-in and a
 * free account to the paywall. Development always opens, the same as
 * `canUseProFeature`.
 *
 * Only HTML is gated. The player, the built chunks and the timings are
 * useless without a page to run them, so verifying a cookie on each would be
 * a dozen signature checks for nothing.
 */
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ file: string[] }> },
) {
  const { file } = await params;
  const rel = resolveLessonPath(file);
  if (!rel) return new NextResponse("Not found", { status: 404 });

  // `new URL(..., req.url)`: without the env var `lessonAudioUrl` returns a
  // relative path, and `NextResponse.redirect` throws on one — a dev-only 500.
  if (rel.endsWith(".mp3")) {
    return NextResponse.redirect(new URL(lessonAudioUrl(rel), req.url), 307);
  }

  if (rel.endsWith(".html")) {
    const user = await getUser();
    if (!user) {
      // Send the reader back to this lesson after sign-in, not to /home: the
      // covers on /courses/writing-lessons are public, so this is the normal
      // first tap of a guest, not an edge case.
      const login = new URL("/login", req.url);
      login.searchParams.set("next", new URL(req.url).pathname);
      return NextResponse.redirect(login);
    }
    if (process.env.NODE_ENV !== "development" && !(await getUserIsPro(user.uid))) {
      return NextResponse.redirect(new URL(pricingHref("/courses/writing-lessons"), req.url));
    }
  }

  const body = await readLessonFile(rel);
  if (!body) return new NextResponse("Not found", { status: 404 });

  const headers: Record<string, string> = {
    "Content-Type": lessonContentType(rel),
    "Cache-Control": lessonCacheControl(rel),
    "X-Robots-Tag": "noindex",
  };

  // The player and timings are revalidated on every load (see
  // lessonCacheControl); a content ETag makes that a 304 rather than a
  // re-download of 90KB of engine on every lesson.
  if (!rel.endsWith(".html")) {
    const etag = `"${createHash("sha1").update(body).digest("base64url").slice(0, 20)}"`;
    headers.ETag = etag;
    if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(new Uint8Array(body), { headers });
}
