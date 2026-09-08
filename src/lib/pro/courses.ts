/**
 * Course Pro gate. Does not import the Cambridge catalog — lesson pages
 * must not ship the books tree.
 */
import { getCurriculumIndex, viewerIsAdmin } from "@/data/courses/ielts-curriculum.server";
import { cached } from "@/lib/content-cache";
import { isFreeCourse, selectFreeCourseKeys } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";

const FREE_PACKS_TTL_MS = 60 * 60 * 1000;

/**
 * Free course keys for the live curriculum (cached with curriculum content).
 */
export async function getFreeCourseKeys(): Promise<Set<string>> {
  const keys = await cached(
    "pro:free-course-keys",
    async () => {
      const sections = await getCurriculumIndex();
      return Array.from(selectFreeCourseKeys(sections));
    },
    FREE_PACKS_TTL_MS,
    ["curriculum-content", "pro-free-courses"],
  );
  return new Set(keys);
}

/**
 * Whether the current session may open a course / lesson.
 * Development: always allow.
 */
export async function canAccessCourse(
  skill: string,
  courseSlug: string,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean }> {
  if (process.env.NODE_ENV === "development") {
    const free = await getFreeCourseKeys();
    const isFree = isFreeCourse(free, skill, courseSlug);
    return { allowed: true, isPro: true, isFree };
  }

  const free = await getFreeCourseKeys();
  const isFree = isFreeCourse(free, skill, courseSlug);
  if (isFree) return { allowed: true, isPro: false, isFree: true };

  const isPro = await getSessionIsPro();
  if (isPro) return { allowed: true, isPro: true, isFree: false };

  // An unpublished section is not in the free set (that set is built from the
  // published curriculum), so without this an admin previewing their own draft
  // course would be shown the Pro paywall on it.
  if (await viewerIsAdmin()) return { allowed: true, isPro: false, isFree: false };
  return { allowed: false, isPro: false, isFree: false };
}
