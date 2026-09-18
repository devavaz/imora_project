/**
 * Freemium access rules (pure, no I/O).
 *
 * Free users get a taste of every catalog section:
 *  - Tests: 1 full test pack per content category (all skills of that pack)
 *  - Drills: 1 drill per question-type category
 *  - Vocabulary: Essential deck + My words
 *  - Courses: 1 course per skill (listening / reading / writing / speaking)
 *  - Podcast: 1 episode per BBC show
 *  - Grammar path: 1 lesson (The Road) / 1 lesson per level (/grammar)
 *  - Career map: 1 field — its map, its job panels and its job pages
 *  - Majors map: 1 cluster — its major readings
 *  - Vocabulary games: Match; the other four are Pro
 *  - Planner: the structured plan is free, the Excalidraw canvas is Pro
 *  - Admission Center: 6-month Pro / lifetime only (2 free foundation lessons)
 *
 * Pro users (`isProActive`) bypass every catalog limit. Admission still
 * requires a 6-month or lifetime plan.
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
  | "mock";

export const FREE_TESTS_PER_CATEGORY = 1;
export const FREE_DRILLS_PER_TYPE = 1;
export const FREE_VOCAB_CARDS = 1;
export const FREE_COURSES_PER_SKILL = 1;
export const FREE_PODCASTS_PER_SHOW = 1;
export const FREE_GRAMMAR_LESSONS = 1;
export const FREE_ADMISSION_LESSONS = 2;
export const FREE_ADMISSION_PACKAGE_SLUG = "foundation";

/**
 * Deck ids free accounts may open. Keep in step with
 * `FREE_VOCAB_DECK_ID` / `MY_WORDS_DECK_ID` in the vocab data module —
 * those name the decks, this gates them.
 */
export const FREE_VOCAB_DECK_IDS = new Set(["saved", "mine"]);

/** Map a Cambridge book id → tests category tab. */
export function bookCategory(bookId: string): TestCategory {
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

/** Vocabulary: only the first card (index 0) is free. Unused — decks are the unit. */
export function isFreeVocabCard(
  cardIndex: number,
  limit: number = FREE_VOCAB_CARDS,
): boolean {
  return cardIndex >= 0 && cardIndex < limit;
}

export function isFreeVocabDeck(deckId: string): boolean {
  return FREE_VOCAB_DECK_IDS.has(deckId);
}

/**
 * First N episodes of each show are free. `ordered` should be the catalog
 * order the hub already uses (newest first) so the sample is a current episode.
 */
export function selectFreePodcastIds(
  ordered: ReadonlyArray<{ id: string; show: string }>,
  limitPerShow: number = FREE_PODCASTS_PER_SHOW,
): Set<string> {
  const countByShow = new Map<string, number>();
  const free = new Set<string>();
  for (const row of ordered) {
    const n = countByShow.get(row.show) ?? 0;
    if (n >= limitPerShow) continue;
    free.add(row.id);
    countByShow.set(row.show, n + 1);
  }
  return free;
}

export function isFreePodcastId(
  freeIds: ReadonlySet<string>,
  episodeId: string,
): boolean {
  return freeIds.has(episodeId);
}

export function isFreeGrammarLesson(
  index: number,
  limit: number = FREE_GRAMMAR_LESSONS,
): boolean {
  return isFreeByIndex(index, limit);
}

/**
 * Admission Center: 6-month and lifetime only.
 * Active Pro with no `proPlan` is treated as lifetime (legacy profiles).
 */
export function hasAdmissionAccess(
  profile?: {
    isPro?: unknown;
    proExpiresAt?: unknown;
    proPlan?: unknown;
  } | null,
): boolean {
  if (!isProActive(profile)) return false;
  const plan = typeof profile?.proPlan === "string" ? profile.proPlan : "";
  return plan === "" || plan === "lifetime" || plan === "6month";
}

/** Primer package — first N lessons are free; the rest need Admission. */
export function isFreeAdmissionLesson(
  packageSlug: string,
  index: number,
  limit: number = FREE_ADMISSION_LESSONS,
): boolean {
  return packageSlug === FREE_ADMISSION_PACKAGE_SLUG && isFreeByIndex(index, limit);
}

/** Stable course key: `"listening/note-completion-basics"`. */
export function courseAccessKey(skill: string, courseSlug: string): string {
  return `${skill}/${courseSlug}`;
}

/**
 * First N courses in each skill section are free.
 * Sections should be in curriculum order (start → mindset → listening → reading → writing → speaking).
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



/* ─────────────────────── Career map, grammar road, canvas, games ───────────
 * The four surfaces that shipped ungated. Each keeps the same shape as the
 * rules above — a *free taste* selected from a stable order, never a hard
 * wall — because all four are also acquisition surfaces: `/job` and
 * `/grammar` are in the sitemap, and a reader who cannot see one lesson or
 * one field has no reason to believe the rest is worth paying for.
 */

/** Fields whose maps and job readings are open to everyone. */
export const FREE_KASB_FIELDS = 1;
/** Major clusters whose readings are open to everyone. */
export const FREE_MAJOR_CLUSTERS = 1;
/** Lessons of each level's road that are open before the paywall. */
export const FREE_GRAMMAR_NODES = 1;

/**
 * The first N fields of the hub's own order are free — map, job panels and
 * job pages alike. `it` leads that list, which is the field most readers
 * arrive for, so the sample is the one they wanted.
 */
export function selectFreeKasbFields(
  orderedSlugs: ReadonlyArray<string>,
  limit: number = FREE_KASB_FIELDS,
): Set<string> {
  return new Set(orderedSlugs.slice(0, Math.max(0, limit)));
}

export function isFreeKasbField(
  freeSlugs: ReadonlySet<string>,
  slug: string,
): boolean {
  return freeSlugs.has(slug);
}

/**
 * The free nodes of one level's road: its preface plus the first `limit`
 * lessons of the reader's own work.
 *
 * Selected **per level**, not from the head of `NODES`, because level is a
 * device-local choice and the three roads start in different places — an
 * Advanced reader whose free sample was three Beginner foundation lessons
 * would be shown nothing they came for. Checkpoints are never counted and
 * never locked: one deals only from lessons the reader has finished, so a
 * free account's checkpoint is empty by construction.
 */
export function selectFreeGrammarNodes(
  road: ReadonlyArray<{ id: string; chapter: string; kind?: string }>,
  startIndex: number,
  limit: number = FREE_GRAMMAR_NODES,
): Set<string> {
  const free = new Set<string>();
  for (const node of road) {
    if (node.chapter === "start") free.add(node.id);
  }
  let taken = 0;
  for (let i = Math.max(0, startIndex); i < road.length && taken < limit; i++) {
    const node = road[i];
    if (node.kind === "checkpoint" || node.chapter === "start") continue;
    free.add(node.id);
    taken++;
  }
  return free;
}

export function isFreeGrammarNode(
  freeIds: ReadonlySet<string>,
  nodeId: string,
  kind?: string,
): boolean {
  return kind === "checkpoint" || freeIds.has(nodeId);
}

/**
 * Vocabulary games. The deck gate above decides *which words* a round may
 * deal; this decides *which rooms* are open at all.
 *
 * Match is the free one because it is the game that explains the others: a
 * board of words and meanings is the whole idea, and a reader who has played
 * it knows what Speed and Memory are before being asked to pay for them.
 * Keep in step with `VOCAB_GAME_PATHS` in `src/lib/sale.ts` — that list names
 * the routes, this one gates them.
 */
export const FREE_VOCAB_GAME_IDS = new Set(["match"]);

export function isFreeVocabGame(game: string): boolean {
  return FREE_VOCAB_GAME_IDS.has(game);
}

/**
 * The planner's Excalidraw canvas is Pro; the structured plan beside it is
 * not, and must stay that way — `lib/home-data.ts` and the Telegram daily
 * reminder both read `study_plans`, so locking the plan would silently take
 * the dashboard and the reminder away from every free account.
 */
export function canUsePlannerCanvas(isPro: boolean): boolean {
  return isPro;
}
