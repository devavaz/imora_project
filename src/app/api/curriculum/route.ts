import { NextResponse } from "next/server";
import { getViewerCurriculumIndex, viewerIsAdmin } from "@/data/courses/ielts-curriculum.server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// GET /api/curriculum — course listing (skills → courses → lessons, no quizzes).
// Public content; no auth required. Quizzes stay on the lesson RSC.
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "curriculum.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const [skills, isAdmin] = await Promise.all([
      getViewerCurriculumIndex(),
      viewerIsAdmin(),
    ]);
    // An admin's response carries unpublished sections, so it must never enter
    // a shared cache. Everyone else gets the same public document as before.
    //
    // `Vary: Cookie` is the other half of that, and without it the first half
    // does nothing: the two responses share a URL, so a CDN that cached the
    // public one would keep serving it to the admin — and, far worse, one that
    // happened to cache an admin's would serve the unpublished course to
    // everyone. Varying on the cookie makes them different cache entries.
    return NextResponse.json(
      { skills },
      {
        headers: {
          "Cache-Control": isAdmin
            ? "private, no-store"
            : "public, s-maxage=3600, stale-while-revalidate=86400",
          Vary: "Cookie",
        },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load curriculum");
  }
}
