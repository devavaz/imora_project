/**
 * Server-side Pro helpers — Firestore + free-pack catalog.
 * Import only from Server Components / API routes.
 */

import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { getCambridgeCatalog } from "@/data/cambridge/queries";
import { cached } from "@/lib/content-cache";
import {
  isFreeTestPack,
  isProActive,
  packKey,
  parsePackFromPath,
  selectFreeTestPacks,
} from "@/lib/pro/access";

const FREE_PACKS_TTL_MS = 60 * 60 * 1000; // match Cambridge catalog cache

/** Sorted the same way as /tests so free picks stay stable. */
function sortCatalogRows(
  tests: Array<{ book_id: string; test_number: number }>,
): Array<{ bookId: string; testNumber: number }> {
  const bookNum = (id: string) => parseInt(id.replace("cambridge-", ""), 10) || 0;
  return [...tests]
    .sort((a, b) =>
      bookNum(a.book_id) !== bookNum(b.book_id)
        ? bookNum(a.book_id) - bookNum(b.book_id)
        : a.test_number - b.test_number,
    )
    .map((t) => ({ bookId: t.book_id, testNumber: t.test_number }));
}

/** Free pack keys for the current catalog (cached 1h). */
export async function getFreeTestPacks(): Promise<Set<string>> {
  return cached(
    "pro:free-test-packs",
    async () => {
      const { tests } = await getCambridgeCatalog();
      return selectFreeTestPacks(sortCatalogRows(tests));
    },
    FREE_PACKS_TTL_MS,
  );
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

export async function getUserIsPro(uid: string): Promise<boolean> {
  try {
    const snap = await adminDb.collection("profiles").doc(uid).get();
    if (!snap.exists) return false;
    return isProActive(snap.data());
  } catch {
    return false;
  }
}

/**
 * Whether the current session may load a Cambridge pack (exam page / audio).
 * Free packs always pass; Pro always passes; otherwise false.
 */
export async function canAccessTestPack(
  bookId: string,
  testNumber: number,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean }> {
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

export { packKey, parsePackFromPath };
