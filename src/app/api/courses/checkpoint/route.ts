import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "@/lib/db";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { getViewerCurriculumIndex } from "@/data/courses/ielts-curriculum.server";

function courseExists(
  sections: Awaited<ReturnType<typeof getViewerCurriculumIndex>>,
  slug: string,
): boolean {
  return sections.some((s) => s.courses.some((c) => c.slug === slug));
}

/** GET — fetch all passed checkpoints for the user */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "checkpoint.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const doc = await db
      .collection("users")
      .doc(user.uid)
      .collection("meta")
      .doc("checkpoints")
      .get();

    const passed: string[] = doc.exists ? doc.data()?.passed || [] : [];
    return NextResponse.json({ passed });
  } catch (error) {
    return apiError(error, "Could not load checkpoints");
  }
}

/**
 * POST — mark a checkpoint as passed.
 * Client-reported scores are ignored (they were used to farm 100 XP).
 * This only records that the named course exists and was marked.
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "checkpoint.post",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { courseSlug } = (await request.json()) as { courseSlug?: unknown };
    if (typeof courseSlug !== "string" || !courseSlug || courseSlug.length > 80) {
      return apiBadRequest("Missing courseSlug");
    }

    const sections = await getViewerCurriculumIndex();
    if (!courseExists(sections, courseSlug)) {
      return apiBadRequest("Unknown course");
    }

    const checkpointRef = db
      .collection("users")
      .doc(user.uid)
      .collection("meta")
      .doc("checkpoints");

    await checkpointRef.set(
      { passed: FieldValue.arrayUnion(courseSlug) },
      { merge: true },
    );

    return NextResponse.json({
      ok: true,
      passed: true,
      xpEarned: 0,
    });
  } catch (error) {
    return apiError(error, "Could not save checkpoint");
  }
}
