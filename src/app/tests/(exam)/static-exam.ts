import "server-only";

import { notFound } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";
import type { CambridgeTest } from "@/data/cambridge/types";
import { forClientExam } from "@/lib/exam-client";
import { isTestPackFree } from "@/lib/pro/server";

/**
 * Shared server half of the four `/tests/<skill>/[book]/[test]` exam pages.
 *
 * These pages are statically generated (ISR), one per book/test. They used to be
 * `force-dynamic` because the Pro gate read the session cookie, which meant
 * every visit — free sample or not — paid for a function invocation, a test
 * read and a full server render of the exam. Nothing in the page depends on
 * who is asking any more:
 *
 *  - A **free** pack's page carries its (answer-stripped) content, which every
 *    visitor was already allowed to load.
 *  - A **paid** pack's page carries no content at all. `GatedExamContent`
 *    fetches it from `/api/exams/content`, which runs the same
 *    `canAccessTestPack` check the page used to. Paid material therefore
 *    never enters the static HTML or RSC payload.
 *
 * The books only change with a deploy; what can change at runtime is an image
 * override (Neon `cambridge_assets`), which is why the pages keep an hourly
 * `revalidate` and `invalidateForSlot` revalidates the four pages of the test
 * it touched. Do not call `cookies()`/`getUser()` from here:
 * that would make the page dynamic again (or 500 during on-demand static
 * generation — see docs/exams.md).
 */

/**
 * Resolve the test for a static exam page, or 404.
 * `initialTest` is non-null only for free packs, and is always answer-stripped.
 */
export async function loadStaticExam(
  book: string,
  test: string,
  isComplete: (data: CambridgeTest) => boolean,
): Promise<{ testNumber: number; isFree: boolean; initialTest: CambridgeTest | null }> {
  const testNumber = Number(test);
  if (!Number.isFinite(testNumber) || testNumber < 1) notFound();

  // Read even for paid packs, so a missing or incomplete test is still a
  // static 404 rather than a page that fails after it has loaded.
  const data = await getCambridgeTest(book, testNumber);
  if (!data || !isComplete(data)) notFound();

  const isFree = await isTestPackFree(book, testNumber);
  return {
    testNumber,
    isFree,
    initialTest: isFree ? forClientExam(data) : null,
  };
}
