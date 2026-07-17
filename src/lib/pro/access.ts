/**
 * Freemium access rules (pure, no I/O).
 *
 * Free users get a taste of every catalog section:
 *  - Tests: 1 full test pack per content category (all skills of that pack)
 *  - Drills: 1 drill per question-type category
 *  - Vocabulary: 1 flashcard
 *  - Courses: 1 course per skill (listening / reading / writing / speaking)
 *
 * Pro users (`isProActive`) bypass every limit.
 */

import { isProActive } from "@/lib/plans";

export { isProActive };

/**
 * Catalog *sources* on /tests (book-level freemium buckets).
 * The hub also has an "All" filter tab that is not a source category.
 */
export type TestCategory =
  | "cambridge"
  | "trainer"
  | "past-papers"
  | "extra"
  | "101"
  | "mock";

export const FREE_TESTS_PER_CATEGORY = 1;
export const FREE_DRILLS_PER_TYPE = 1;
export const FREE_VOCAB_CARDS = 1;
export const FREE_COURSES_PER_SKILL = 1;

/** Map a Cambridge book id → tests category tab. */
export function bookCategory(bookId: string): TestCategory {
  if (bookId === "101") return "101";
  if (bookId.startsWith("real-ielts-")) return "past-papers";
  if (bookId.startsWith("zim-")) return "trainer";
  if (bookId.startsWith("gold-")) return "extra";
  if (
    bookId === "kaplan-premier" ||
    bookId === "mcgraw-ielts-6" ||
    bookId === "succeed-ielts-9" ||
    bookId === "lee-actual-rw" ||
    bookId === "actual-tests-reading" ||
    bookId === "road-to-ielts-reading" ||
    bookId === "road-to-ielts-listening" ||
    bookId.startsWith("barrons-") ||
    bookId.startsWith("practical-strategies")
  ) {
    return "extra";
  }
  return "cambridge";
}

/** Stable pack key used everywhere: `"cambridge-18/test-1"`. */
export function packKey(bookId: string, testNumber: number): string {
  return `${bookId}/test-${testNumber}`;
}

/**
 * From an ordered catalog of tests (same sort as /tests), pick the first pack
 * of each category as free. Returns the set of free pack keys.
 */
export function selectFreeTestPacks(
  ordered: ReadonlyArray<{ bookId: string; testNumber: number }>,
  limitPerCategory: number = FREE_TESTS_PER_CATEGORY,
): Set<string> {
  const countByCat = new Map<TestCategory, number>();
  const free = new Set<string>();

  for (const row of ordered) {
    const cat = bookCategory(row.bookId);
    const n = countByCat.get(cat) ?? 0;
    if (n >= limitPerCategory) continue;
    free.add(packKey(row.bookId, row.testNumber));
    countByCat.set(cat, n + 1);
  }

  return free;
}

export function isFreeTestPack(
  freePacks: ReadonlySet<string>,
  bookId: string,
  testNumber: number,
): boolean {
  return freePacks.has(packKey(bookId, testNumber));
}

/**
 * Parse `bookId` + `testNumber` from a source string or R2 key.
 * Accepts:
 *  - `"cambridge-18/test-1"`
 *  - `"cambridge/cambridge-18/test-1/listening-section-1.mp3"`
 *  - `"/cambridge/cambridge-18/test-1/..."`
 */
export function parsePackFromPath(
  path: string,
): { bookId: string; testNumber: number } | null {
  const cleaned = path.replace(/^\/+/, "");
  // Strip optional "cambridge/" media prefix.
  const rest = cleaned.startsWith("cambridge/")
    ? cleaned.slice("cambridge/".length)
    : cleaned;
  const m = rest.match(/^([a-z0-9-]+)\/test-(\d+)/i);
  if (!m) return null;
  const testNumber = Number(m[2]);
  if (!Number.isFinite(testNumber) || testNumber < 1) return null;
  return { bookId: m[1], testNumber };
}

/** First N items in a stable ordered list are free (drills per type). */
export function isFreeByIndex(
  index: number,
  limit: number = FREE_DRILLS_PER_TYPE,
): boolean {
  return index >= 0 && index < limit;
}

/** Free set of drill ids = first N in the ordered list for that type. */
export function selectFreeDrillIds(
  orderedIds: ReadonlyArray<string>,
  limit: number = FREE_DRILLS_PER_TYPE,
): Set<string> {
  return new Set(orderedIds.slice(0, Math.max(0, limit)));
}

export function isFreeDrillId(
  freeIds: ReadonlySet<string>,
  drillId: string,
): boolean {
  return freeIds.has(drillId);
}

/** Vocabulary: only the first card (index 0) is free. */
export function isFreeVocabCard(
  cardIndex: number,
  limit: number = FREE_VOCAB_CARDS,
): boolean {
  return cardIndex >= 0 && cardIndex < limit;
}

/** Stable course key: `"listening/note-completion-basics"`. */
export function courseAccessKey(skill: string, courseSlug: string): string {
  return `${skill}/${courseSlug}`;
}

/**
 * First N courses in each skill section are free.
 * Sections should be in curriculum order (listening → reading → writing → speaking).
 */
export function selectFreeCourseKeys(
  sections: ReadonlyArray<{
    key: string;
    courses: ReadonlyArray<{ slug: string }>;
  }>,
  limitPerSkill: number = FREE_COURSES_PER_SKILL,
): Set<string> {
  const free = new Set<string>();
  for (const section of sections) {
    const n = Math.min(Math.max(0, limitPerSkill), section.courses.length);
    for (let i = 0; i < n; i++) {
      free.add(courseAccessKey(section.key, section.courses[i].slug));
    }
  }
  return free;
}

export function isFreeCourse(
  freeKeys: ReadonlySet<string>,
  skill: string,
  courseSlug: string,
): boolean {
  return freeKeys.has(courseAccessKey(skill, courseSlug));
}

/**
 * Unified access check. Pro always wins; otherwise free-flag decides.
 */
export function canAccess(
  isPro: boolean,
  isFreeContent: boolean,
): boolean {
  return isPro || isFreeContent;
}

/** Profile-shaped Pro check for clients that only have `isPro` (+ optional expiry). */
export function profileIsPro(
  profile?: { isPro?: unknown; proExpiresAt?: unknown } | null,
): boolean {
  return isProActive(profile);
}
