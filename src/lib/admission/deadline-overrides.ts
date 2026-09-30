import "server-only";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { cached, invalidateContentCache } from "@/lib/content-cache";

/**
 * Hand-set university deadlines, kept beside the researched corpus rather than
 * inside it.
 *
 * ## Why this is not a file edit
 *
 * The Cambridge test editor writes JSON into this repo and the change is live
 * on the next request, because `local-loader.ts` reads those files with `fs`.
 * The university corpus is the opposite: `lib/content/universities.ts` does a
 * *static* `import` of `index.json`, so the corpus is compiled into the bundle
 * at build time. An admin app writing the file would appear to work in dev and
 * do nothing in production until the next deploy — the silent-miss failure
 * this codebase keeps being bitten by. A row in the store is the only version
 * that is actually live when someone presses save.
 *
 * Same shape as the `cambridge_assets` image overrides: a small collection
 * read at query time and laid over the content, never merged back into it.
 *
 * ## Precedence, and why the override wins
 *
 * A research run writes a date that was true when it ran; a person setting one
 * by hand is looking at the university's page today. So the override wins, and
 * it carries `researchedDeadline` — the value it displaced — so a later run
 * can be compared against it and this row can be audited without guessing.
 * The corpus file is never rewritten, so `uni:research` stays the source of
 * truth for everything else on the row.
 */

const COLLECTION = "university_deadlines";
const CACHE_KEY = "admission:university-deadlines";
/** Short: an admin who fixes a date wants to see it, and the row is tiny. */
const TTL_MS = 60_000;

type DeadlineOverride = {
  /** The record id, e.g. `tum-ba`. */
  id: string;
  deadline: string;
  /** The university page the date was read on — always on its own domain. */
  sourceUrl: string;
  /** What the corpus said, so a later research run can be reconciled. */
  researchedDeadline: string;
  /** Epoch ms. */
  updatedAt: number;
  /** Firebase uid, or `"bearer"` when set by the admin app's shared secret. */
  updatedBy: string;
};

function isOverride(v: unknown): v is DeadlineOverride {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.deadline === "string" && typeof o.sourceUrl === "string";
}

/**
 * Every override as a plain array — the shape that crosses the cache.
 *
 * **It must not be a `Map`.** `cached()` puts the value through
 * `unstable_cache` in production, which serialises it, and a Map deserialises
 * to `{}` — so `overrides.get(id)` became "b.get is not a function" the moment
 * the value came back from the Data Cache rather than from the in-process one.
 * `next dev` skips that layer entirely, so this worked perfectly by hand and
 * broke the production build. Anything handed to `cached()` has to survive
 * `JSON.stringify`.
 *
 * One read for the whole collection rather than one per row: the list page
 * renders all 247 rows at once, so a per-row lookup would be 247 queries to
 * apply a handful of overrides.
 */
async function readOverrideList(): Promise<DeadlineOverride[]> {
  return cached(
    CACHE_KEY,
    async () => {
      const out: DeadlineOverride[] = [];
      try {
        const snap = await db.collection(COLLECTION).get();
        for (const doc of snap.docs) {
          const data = doc.data();
          if (!isOverride(data)) continue;
          out.push({
            id: doc.id,
            deadline: data.deadline,
            sourceUrl: data.sourceUrl,
            researchedDeadline:
              typeof data.researchedDeadline === "string" ? data.researchedDeadline : "",
            updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : 0,
            updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : "",
          });
        }
      } catch (err) {
        // A store that is down — or absent, as it is in CI, where the build
        // prerenders this page with no DATABASE_URL — must not take the
        // universities page with it. Every row still has its researched
        // deadline, which is what shipped before this feature existed.
        console.error(
          JSON.stringify({
            level: "error",
            event: "deadline_overrides_unavailable",
            message: err instanceof Error ? err.message.slice(0, 300) : String(err),
          }),
        );
      }
      return out;
    },
    TTL_MS,
  );
}

/** Every override, keyed by record id, built on this side of the cache. */
export async function readDeadlineOverrides(): Promise<Map<string, DeadlineOverride>> {
  const list = await readOverrideList();
  return new Map(Array.isArray(list) ? list.map((o) => [o.id, o]) : []);
}

/**
 * After a write: drop the cached read (the Pro list's API reads through it)
 * and regenerate the static `/admission/universities` page, whose free preview
 * is cut from the same rows. `invalidateContentCache` already expires the
 * shared `content` tag the page's read carried; the path is named as well so
 * the page does not depend on that tag bookkeeping. Pro readers holding the
 * list in their browser see the change within the API's `max-age` (5 min).
 */
function invalidateOverrides(): void {
  invalidateContentCache(CACHE_KEY);
  try {
    revalidatePath("/admission/universities");
  } catch {
    // Outside a Next request context (scripts, tests) revalidatePath throws.
  }
}

/** Write one override and make it visible immediately. */
export async function setDeadlineOverride(
  entry: Omit<DeadlineOverride, "updatedAt">,
): Promise<void> {
  const { id, ...rest } = entry;
  await db
    .collection(COLLECTION)
    .doc(id)
    .set({ ...rest, updatedAt: Date.now() }, { merge: true });
  invalidateOverrides();
}

/** Drop an override, returning the row to whatever the corpus says. */
export async function clearDeadlineOverride(id: string): Promise<void> {
  await db.collection(COLLECTION).doc(id).delete();
  invalidateOverrides();
}
