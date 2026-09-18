import { NextResponse } from "next/server";

import { getUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { trackServerAsync } from "@/lib/analytics/server";
import { createSharedResult, deleteSharedResult } from "@/lib/share/server";
import { normalizeShareToken, shareUrl } from "@/lib/share/codes";
import { appOrigin } from "@/lib/site";
import type { SharedResultLink } from "@/lib/share/types";

export const dynamic = "force-dynamic";

/**
 * POST — publish a card for a paper this account really sat.
 * DELETE — take one down.
 *
 * The body names the session and nothing else. Every figure that reaches the
 * card is read server-side out of the learner's own recent-sessions aggregate
 * (see `lib/share/server.ts`), so this route cannot be talked into minting a
 * band 9 by a request that says so.
 *
 * Two things the body *is* allowed to decide, because neither is a claim about
 * a result: which session to publish, and whether to be named. The name itself
 * still comes off the profile — a name in the body would publish a card under
 * somebody else's.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  // Not shared (per-instance is fine): the durable wall is
  // MAX_SHARES_PER_ACCOUNT in the store, and a card costs one row, not money
  // or a secret. This is here to bound a loop, not to be the ceiling.
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "share.result",
    limit: 20,
    windowMs: 10 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await req.json();
    const sessionKey = body?.sessionKey;
    const moduleLabel = typeof body?.moduleLabel === "string" ? body.moduleLabel : "";
    const testLabel = typeof body?.testLabel === "string" ? body.testLabel : "";
    if (typeof sessionKey !== "string" || !moduleLabel || !testLabel) {
      return apiBadRequest("sessionKey, moduleLabel and testLabel are required");
    }

    // Opt-in, and resolved here rather than trusted from the request. Read
    // only when the sharer asked to be named — an unnamed card costs no read.
    let name = "";
    if (body?.withName === true) {
      const snap = await db.collection("profiles").doc(user.uid).get();
      name = firstNameOf(snap.data()?.displayName ?? user.name);
    }

    const record = await createSharedResult({
      uid: user.uid,
      sessionKey,
      moduleLabel,
      testLabel,
      name,
    });

    // No matching session for this account. Deliberately the same answer as a
    // malformed key: a caller probing for which session keys exist learns
    // nothing from the difference.
    if (!record) return apiBadRequest("No shareable result for that session");

    trackServerAsync("result_shared", user.uid, {
      module: record.module,
      band: record.band,
      named: record.name.length > 0,
    });

    const payload: SharedResultLink = {
      token: record.token,
      url: shareUrl(appOrigin(), record.token),
    };
    return NextResponse.json(payload);
  } catch (e) {
    return apiError(e, "Could not create the share link");
  }
}

export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  try {
    const token = normalizeShareToken(new URL(req.url).searchParams.get("token"));
    if (!token) return apiBadRequest("token is required");

    const removed = await deleteSharedResult(user.uid, token);
    // `ok: false` rather than 404: whether a token exists is not something a
    // non-owner should be able to learn by watching status codes.
    return NextResponse.json({ ok: removed });
  } catch (e) {
    return apiError(e, "Could not remove the share link");
  }
}

/**
 * First name only.
 *
 * A card goes into a group chat, where "Aziza" is how she is known and
 * "Aziza Karimova" is how a form knows her. It is also the smaller disclosure
 * of the two, which is the right default for something published at a public
 * URL.
 */
function firstNameOf(displayName: string | null | undefined): string {
  const first = String(displayName ?? "").trim().split(/\s+/)[0] ?? "";
  return first === "Student" ? "" : first.slice(0, 40);
}
