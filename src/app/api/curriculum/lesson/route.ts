import { NextResponse } from "next/server";
import { getLesson, getLessonBody } from "@/data/courses/ielts-curriculum.server";
import { getUser } from "@/lib/auth-server";
import { parseLessonBody } from "@/lib/lesson-blocks";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * One lesson, as typed blocks.
 *
 * The website renders these bodies as MDX in a server component. Neither of
 * the other two apps can — React Native has no MDX runtime, and the Mini App
 * is not shipping one over a chat connection — so the body is resolved to the
 * block union in `lib/lesson-blocks.ts` and handed over ready to draw.
 *
 * **Authenticated, but not Pro-gated**, which is the same line the phone
 * draws: bodies ship in its binary regardless of lock state because the app
 * must work offline, and `locked` gates the *interface*. Real entitlement is
 * enforced where it can be — on the marking and grading routes — not by
 * withholding prose the same account can read on the website.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "curriculum.lesson",
    limit: 90,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(req.url);
  const skill = (url.searchParams.get("skill") ?? "").trim();
  const course = (url.searchParams.get("course") ?? "").trim();
  const lesson = (url.searchParams.get("lesson") ?? "").trim();

  // Slugs are path segments in the document key, so anything that is not a
  // slug is refused rather than concatenated into a lookup.
  const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/i;
  if (!SLUG.test(skill) || !SLUG.test(course) || !SLUG.test(lesson)) {
    return apiBadRequest("skill, course and lesson are required");
  }

  try {
    const [found, mdx] = await Promise.all([
      getLesson(skill, course, lesson),
      getLessonBody(skill, course, lesson),
    ]);

    if (!found) {
      return NextResponse.json({ error: "No such lesson" }, { status: 404 });
    }

    return NextResponse.json(
      {
        lesson: {
          slug: found.lesson.slug,
          title: found.lesson.title,
          summary: found.lesson.summary,
          minutes: found.lesson.minutes,
          // The quiz gates completion on every surface, so it travels with
          // the body rather than being fetched separately.
          quiz: found.lesson.quiz ?? null,
        },
        // Where this sits in its course. A reader who deep-links into a
        // lesson needs the same "3 of 15" the contents list would have shown
        // them, and the next slug is what lets the reader advance without
        // going back out to pick one.
        course: {
          slug: found.course.slug,
          title: found.course.title,
          index: found.index,
          total: found.course.lessons.length,
        },
        prev: found.prev ? { slug: found.prev.slug, title: found.prev.title } : null,
        next: found.next ? { slug: found.next.slug, title: found.next.title } : null,
        blocks: mdx ? parseLessonBody(mdx) : [],
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return apiError(error, "Could not load that lesson");
  }
}
