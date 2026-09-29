import { NextResponse } from "next/server";

import { db, FieldValue } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { parsePlanItemKey } from "@/lib/admission/plan-items";
import {
  PLAN_COLLECTION,
  PLAN_DOC,
  computePlanStats,
  isRealItem,
  readPlanItems,
} from "@/lib/admission/plan-server";

export const dynamic = "force-dynamic";

/**
 * The reader's admission plan: which of the library's action items they have
 * ticked off.
 *
 * ## Why this is not on the profile document
 *
 * `courseProgress` lives on `profiles/{uid}` because every surface needs it and
 * it is one boolean per lesson. This map is one entry per *step* — a reader
 * three countries deep carries a few hundred — and the profile document is read
 * on essentially every page load. Parking a few hundred keys there would put
 * them on the wire for every one of those reads to serve a page that does not
 * want them. It gets its own document, read by exactly the two surfaces that
 * use it, and the profile keeps only the two scalars the Telegram cron needs
 * (`admissionOpenTasks`, `admissionFocusPackage`) so the cron pays no extra
 * read per user.
 *
 * ## Why the server checks that an item exists
 *
 * Item ids are content-derived (see `lib/admission/plan-items`), so a client
 * that invented one would write a key nothing can ever render or count — the
 * map would grow without bound and the totals would drift. Nothing paid leaks
 * either way: a tick is not lesson text. But the count *is* what the reminder
 * message quotes, so it has to mean something.
 */

/** A bulk merge carries one device's local ticks; a phone cannot hold more. */
const MAX_KEYS = 500;

interface PlanResponse {
  items: Record<string, true>;
  packages: Record<string, { done: number; total: number }>;
  open: number;
}

function planRef(uid: string) {
  return db.collection("profiles").doc(uid).collection(PLAN_COLLECTION).doc(PLAN_DOC);
}

// GET — the whole tick map plus the per-package counts.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-plan.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await planRef(user.uid).get();
    const items = readPlanItems(snap.data());
    const { packages, open } = await computePlanStats(items);
    return NextResponse.json({ items, packages, open } satisfies PlanResponse);
  } catch (error) {
    return apiError(error, "Could not load your plan");
  }
}

// POST — tick or untick. `{ key, done }` for a tap, `{ keys, done }` to merge a
// device's offline ticks up on sign-in.
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "admission-plan.post",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      key?: unknown;
      keys?: unknown;
      done?: unknown;
    };
    const done = body.done !== false; // ticking is the default
    const raw = Array.isArray(body.keys) ? body.keys : body.key != null ? [body.key] : [];
    if (raw.length === 0) return apiBadRequest("No items given");
    if (raw.length > MAX_KEYS) return apiBadRequest("Too many items");

    const valid: string[] = [];
    for (const candidate of raw) {
      const parsed = parsePlanItemKey(candidate);
      if (!parsed) continue;
      if (!await isRealItem(parsed.packageSlug, parsed.lessonSlug, parsed.id)) continue;
      valid.push(candidate as string);
    }
    if (valid.length === 0) return apiBadRequest("No such items");

    const ref = planRef(user.uid);
    const profileRef = db.collection("profiles").doc(user.uid);

    // Read, count and write under the plan row's lock. The ticks themselves
    // are dotted merges and would survive a plain read, but the counts are
    // computed from that read: two quick taps in flight together each counted
    // a map missing the other's tick, and whichever landed last left
    // `packages` and the reminder's `admissionOpenTasks` one short until the
    // next tap. `claim` first so a reader's very first ticks lock a row too.
    const { items, packages, open } = await db.runTransaction(async (tx) => {
      await tx.claim(ref, {});
      const snap = await tx.get(ref);
      const items = readPlanItems(snap.data());

      // The counts have to describe the map *after* this write, and the stats
      // helper takes a map — so apply the change here and hand it the result,
      // rather than writing first and paying a second read to count.
      const updates: Record<string, unknown> = {};
      for (const key of valid) {
        updates[`items.${key}`] = done ? true : FieldValue.delete();
        if (done) items[key] = true;
        else delete items[key];
      }

      const { packages, open } = await computePlanStats(items);
      const focus = parsePlanItemKey(valid[valid.length - 1])?.packageSlug ?? null;

      updates.packages = packages;
      updates.updatedAt = new Date().toISOString();

      tx.set(ref, updates, { merge: true });
      // The two scalars the daily sweep reads straight off the profile page it
      // is already paging through. `focus` is the package just touched, which
      // is the one a nudge should name.
      tx.set(
        profileRef,
        { admissionOpenTasks: open, admissionFocusPackage: focus },
        { merge: true },
      );
      return { items, packages, open };
    });

    return NextResponse.json({ ok: true, items, packages, open } satisfies PlanResponse & {
      ok: true;
    });
  } catch (error) {
    return apiError(error, "Could not save your plan");
  }
}
