/**
 * Server-side Pro helpers — Firestore + free-pack catalog.
 * Import only from Server Components / API routes.
 */

import { cache } from "react";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { getCambridgeBookIndex, orderCatalogRows } from "@/data/cambridge/queries";
import { getDrillById, isDrillIdFree } from "@/data/drills/queries";
import { getSections } from "@/data/courses/ielts-curriculum.server";
import { cached } from "@/lib/content-cache";
import {
  isFreeCourse,
  isFreeTestPack,
  isProActive,
  packKey,
  parsePackFromPath,
  selectFreeCourseKeys,
  selectFreeTestPacks,
} from "@/lib/pro/access";

const FREE_PACKS_TTL_MS = 60 * 60 * 1000; // match Cambridge catalog cache

/**
 * Free pack keys for the current catalog (cached 1h). Reads only the book
 * index (id + testNumbers) — this gates every exam page and audio request, so
 * it must never pull full test docs.
 *
 * Stored as a string[] in the Next Data Cache (Sets are not JSON-serializable),
 * then rehydrated to a Set for callers.
 */
export async function getFreeTestPacks(): Promise<Set<string>> {
  const keys = await cached(
    "pro:free-test-packs",
    async () => {
      const books = await getCambridgeBookIndex();
      return Array.from(selectFreeTestPacks(orderCatalogRows(books)));
    },
    FREE_PACKS_TTL_MS,
    ["cambridge-content", "pro-free-packs"],
  );
  return new Set(keys);
}

export async function isTestPackFree(
  bookId: string,
  testNumber: number,
): Promise<boolean> {
  const free = await getFreeTestPacks();
  return isFreeTestPack(free, bookId, testNumber);
}

/** Resolve Pro from the session cookie + profiles doc. */
export async function getSessionIsPro(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  return getUserIsPro(user.uid);
}

/** Per-request dedupe — exam shell + audio gate often both need Pro status. */
export const getUserIsPro = cache(async (uid: string): Promise<boolean> => {
  try {
    const snap = await db.collection("profiles").doc(uid).get();
    if (!snap.exists) return false;
    return isProActive(snap.data());
  } catch (error) {
    // A read failure is NOT proof the user is free — it downgrades a paying
    // customer to the paywall. We still fail closed (never hand out paid
    // content on an error), but it must be visible in logs, because the
    // symptom users report is "I'm Pro and the app is locked" with nothing
    // recorded anywhere to explain it.
    console.error("[pro.getUserIsPro] profile read failed; denying Pro for", uid, error);
    return false;
  }
});

/**
 * Whether the current session may load a Cambridge pack (exam page / audio).
 * Free packs always pass; Pro always passes; otherwise false.
 *
 * Development: always allow — so re-seeded / new books (e.g. Gold imports)
 * open on localhost without a Pro account. Production freemium is unchanged.
 */
export async function canAccessTestPack(
  bookId: string,
  testNumber: number,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean }> {
  if (process.env.NODE_ENV === "development") {
    const isFree = await isTestPackFree(bookId, testNumber);
    return { allowed: true, isPro: true, isFree };
  }

  const isFree = await isTestPackFree(bookId, testNumber);
  if (isFree) return { allowed: true, isPro: false, isFree: true };

  const isPro = await getSessionIsPro();
  return { allowed: isPro, isPro, isFree: false };
}

/**
 * Gate for `/api/cambridge-audio` paths like
 * `cambridge/cambridge-18/test-1/listening-section-1.mp3`.
 */
export async function canAccessAudioPath(
  path: string,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean }> {
  const parsed = parsePackFromPath(path);
  if (!parsed) {
    // Unknown layout — require Pro so we never open the whole bucket free.
    const isPro = await getSessionIsPro();
    return { allowed: isPro, isPro, isFree: false };
  }
  return canAccessTestPack(parsed.bookId, parsed.testNumber);
}

/**
 * Whether the current session may load / score a drill (item + submit APIs).
 * Free sample ids always pass; Pro always passes.
 * Development: always allow (same as test packs).
 */
export async function canAccessDrill(
  drillId: string,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean; found: boolean }> {
  const drill = await getDrillById(drillId);
  if (!drill) {
    return { allowed: false, isPro: false, isFree: false, found: false };
  }

  if (process.env.NODE_ENV === "development") {
    return { allowed: true, isPro: true, isFree: true, found: true };
  }

  const isFree = await isDrillIdFree(drill);
  if (isFree) return { allowed: true, isPro: false, isFree: true, found: true };

  const isPro = await getSessionIsPro();
  return { allowed: isPro, isPro, isFree: false, found: true };
}

/**
 * Free course keys for the live curriculum (cached with curriculum content).
 */
export async function getFreeCourseKeys(): Promise<Set<string>> {
  const keys = await cached(
    "pro:free-course-keys",
    async () => {
      const sections = await getSections();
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
  return { allowed: isPro, isPro, isFree: false };
}

export { packKey, parsePackFromPath };
