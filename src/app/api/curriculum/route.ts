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
    return NextResponse.json(
      { skills },
      {
        headers: {
          "Cache-Control": isAdmin
            ? "private, no-store"
            : "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load curriculum");
  }
}
