/**
 * Server-side Pro helpers — Firestore + free-pack catalog.
 * Import only from Server Components / API routes.
 */

import { cache } from "react";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { getCambridgeBookIndex, orderCatalogRows } from "@/data/cambridge/queries";
import { cached } from "@/lib/content-cache";
import {
  isFreeTestPack,
  isProActive,
  packKey,
  parsePackFromPath,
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
    const snap = await adminDb.collection("profiles").doc(uid).get();
    if (!snap.exists) return false;
    return isProActive(snap.data());
  } catch {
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

export { packKey, parsePackFromPath };
