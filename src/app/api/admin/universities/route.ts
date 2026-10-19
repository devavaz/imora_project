import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/lib/auth-server";
import { sameSecret } from "@/lib/same-secret";
import { isAdminUser } from "@/lib/admin";
import { apiError } from "@/lib/api-error";
import { getUniversities } from "@/lib/content/universities";
import {
  clearDeadlineOverride,
  readDeadlineOverrides,
  setDeadlineOverride,
} from "@/lib/admission/deadline-overrides";
import {
  isPastDeadline,
  todayIso,
  validateDeadlineEdit,
} from "@/lib/admission/university-deadline";

export const dynamic = "force-dynamic";

/**
 * Search the university corpus and repair a deadline by hand.
 *
 * A deadline is the only figure on a row that goes wrong on its own: a
 * research run correct in March is wrong in September with nobody having
 * touched it, and four records were serving dates that had already passed. The
 * research pipeline is the fix for a *stale* corpus; this is the fix for the
 * twenty minutes between noticing and re-running it.
 *
 * Nothing else on a row is editable here. See
 * `lib/admission/university-deadline.ts` for why, and
 * `lib/admission/deadline-overrides.ts` for why the edit is a store row rather
 * than a write into `content/admission/universities/`.
 *
 * Auth is the pattern the other `/api/admin/*` routes use — a Firebase admin
 * session cookie, or a bearer token for the separate ImoraAdmin app.
 */
function bearerOk(req: NextRequest): boolean {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return false;
  const token = m[1].trim();
  if (!token) return false;
  // No CRON_SECRET here: that secret lives at cron-job.org to call the daily
  // reminder route, and a scheduler's credential must not authorize admin
  // writes (`/api/admin/pro-activated` refuses it for the same reason).
  // CONTENT_CACHE_SECRET only stands in while ADMIN_SECRET is unset — see
  // /api/admin/pro-activated for why the two keys are not the same privilege.
  const secrets = [
    process.env.ADMIN_SECRET || process.env.CONTENT_CACHE_SECRET,
    process.env.NODE_ENV === "development" ? process.env.ADMIN_PASSWORD : undefined,
  ].filter((s): s is string => Boolean(s));
  // Constant time, and every candidate compared — `includes` leaks through
  // timing how much of a guess matched (same as /api/admin/pro-activated).
  let ok = false;
  for (const secret of secrets) ok = sameSecret(secret, token) || ok;
  return ok;
}

async function authorize(
  req: NextRequest,
): Promise<{ ok: true; who: string } | { ok: false }> {
  const user = await getUser();
  if (isAdminUser(user)) return { ok: true, who: user?.uid ?? "admin" };
  if (bearerOk(req)) return { ok: true, who: "bearer" };
  return { ok: false };
}

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

/**
 * `GET ?q=<text>` — matching rows, newest problems first.
 *
 * Ordered by deadline ascending so the expired and nearly-expired rows are at
 * the top of the result, which is what somebody opening this screen came to
 * find. `?stale=1` narrows it to only those, for the common case of "show me
 * what is broken".
 */
export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) return forbidden();

  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const staleOnly = searchParams.get("stale") === "1";
    const today = todayIso();

    const { rows, source } = getUniversities();
    const overrides = await readDeadlineOverrides();

    const items = rows
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.country.toLowerCase() === q
        );
      })
      .map((r) => {
        const o = overrides.get(r.id);
        const deadline = o?.deadline ?? r.deadline;
        return {
          id: r.id,
          name: r.name,
          city: r.city,
          country: r.country,
          level: r.level,
          website: r.website,
          /** What the page is showing right now. */
          deadline,
          /** What the corpus file says, whether or not it is being overridden. */
          researchedDeadline: r.deadline,
          past: isPastDeadline(deadline, today),
          override: o
            ? { sourceUrl: o.sourceUrl, updatedAt: o.updatedAt, updatedBy: o.updatedBy }
            : null,
        };
      })
      .filter((r) => (staleOnly ? r.past : true))
      .sort((a, b) => a.deadline.localeCompare(b.deadline));

    return NextResponse.json({
      today,
      source,
      total: items.length,
      pastCount: items.filter((i) => i.past).length,
      items: items.slice(0, 100),
    });
  } catch (e) {
    return apiError(e, "Could not read universities");
  }
}

/** `POST { id, deadline, sourceUrl }` — set one row's deadline. */
export async function POST(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) return forbidden();

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const target = getUniversities().rows.find((r) => r.id === id);
    if (!target) {
      return NextResponse.json({ error: `No university with id "${id}"` }, { status: 404 });
    }

    const check = validateDeadlineEdit({
      deadline: body.deadline,
      sourceUrl: body.sourceUrl,
      website: target.website,
      today: todayIso(),
    });
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    await setDeadlineOverride({
      id,
      deadline: check.value.deadline,
      sourceUrl: check.value.sourceUrl,
      // The value being displaced, so a later research run can be reconciled
      // against what a person decided. Always the corpus's own date, never a
      // previous override — otherwise re-editing a row would lose it.
      researchedDeadline: target.deadline,
      updatedBy: auth.who,
    });

    return NextResponse.json({ ok: true, id, deadline: check.value.deadline });
  } catch (e) {
    return apiError(e, "Could not save the deadline");
  }
}

/** `DELETE ?id=` — drop the override and fall back to the researched date. */
export async function DELETE(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) return forbidden();

  try {
    const id = (new URL(req.url).searchParams.get("id") ?? "").trim();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    await clearDeadlineOverride(id);
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return apiError(e, "Could not clear the override");
  }
}
