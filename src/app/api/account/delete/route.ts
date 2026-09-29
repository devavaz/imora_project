import { NextResponse } from "next/server";

import { apiError, apiUnauthorized } from "@/lib/api-error";
import { getUser } from "@/lib/auth-server";
import { withTransaction } from "@/lib/db/client";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/delete — erase this account and everything keyed to it.
 *
 * This exists because both apps promised it and neither could keep the
 * promise. The phone has had a Delete account row since Telegram sign-in
 * started minting accounts on first use (App Store 5.1.1(v)), but all it
 * could reach was the Firebase credential — every row this database holds
 * survived under a uid nobody could sign in as any more. The web offered no
 * deletion at all. Google Play requires that deleting an account actually
 * deletes the data behind it, so "the login is gone" was never an answer.
 *
 * ## Why the subcollections are a prefix, not a list
 *
 * Every document lives in one `documents` table keyed by `(collection, id)`,
 * where a subcollection is spelled into the collection name —
 * `profiles/<uid>/aggregates`. So the honest delete is a *prefix* delete:
 * `profiles/<uid>/%` takes aggregates, dailyActivity, courses, meta, drills
 * and cambridge_tests in one statement, and keeps taking them when the
 * seventh subcollection is added. A hand-kept list goes stale silently, and
 * its failure mode is leaving a fragment of someone's data behind *after*
 * telling them it was gone.
 *
 * ## Why the two tables below were read off the database, not the code
 *
 * They were built by listing what `documents` actually contains, because
 * reading the call sites missed real collections — `teacher_partners`,
 * `planner_canvas`, `leaderboard_scores`, `referrals`, `referral_codes` and
 * `telegramLinks` all hold user data and none of them are obvious from the
 * routes that write them. When adding a collection that stores anything per
 * person, add it here in the same change.
 *
 * ## What is deliberately kept
 *
 * `payment_orders` stays. A completed payment is an accounting record, and
 * deleting the books because the customer left is not a privacy improvement —
 * retaining transaction records to meet tax obligations is a recognised
 * exception, and one to *disclose in the privacy policy* rather than quietly
 * work around. Nothing in it can be signed in with, and the account it points
 * at will no longer exist. If that call changes, change it here.
 *
 * `referrals` is deleted from the student's side (`studentUid`) and the
 * teacher's codes are deleted with them, but a referral row is also a
 * teacher's earning record — the same tension as payments. Rows are removed
 * for whichever side is leaving, which is the reading that favours the person
 * asking to be forgotten.
 *
 * ## Order
 *
 * The data goes inside a transaction, so a failure halfway leaves the account
 * whole rather than half-erased. The Firebase credential goes *last and
 * outside* it: it cannot be rolled back, so it must not succeed before a
 * database error undoes everything else. An account whose rows are gone but
 * whose login survives is fixable by running this again; a login that works
 * and points at nothing is not.
 *
 * ## Why the session cookie is cleared, and why that alone is not enough
 *
 * `__session` is a Firebase session cookie, and `getUser()` verifies it
 * *offline* by default (`checkRevoked` is opt-in — see `lib/auth-server.ts`).
 * Deleting the Firebase user therefore does not stop the cookie already in
 * the browser from authenticating: for the rest of its five days every
 * routine route still reads a valid uid off it, and the first write that
 * merges — a lesson completion — recreates `profiles/<uid>` for an account
 * that no longer exists. So the response expires the cookie, and refresh
 * tokens are revoked first so the `checkRevoked: true` routes reject the
 * session even if a copy of the cookie survives elsewhere.
 */

/** Docs whose id *is* the uid — one row each. */
const UID_KEYED = [
  "profiles",
  "study_plans",
  "vocab_saved",
  "vocab_progress",
  "grade_usage",
  "ai_usage",
  "users",
  "teacher_partners",
  // The planner's canvas is gone, but the scenes readers drew before it went
  // are still stored — and still theirs to have deleted.
  "planner_canvas",
] as const;

/** Collections holding the uid in the JSON body, and the field that holds it. */
const UID_IN_BODY: ReadonlyArray<{ collection: string; field: string }> = [
  { collection: "practice_sessions", field: "user_id" },
  { collection: "feedback", field: "user_id" },
  { collection: "leaderboard_scores", field: "user_id" },
  { collection: "telegramChats", field: "uid" },
  { collection: "telegramLinks", field: "uid" },
  { collection: "referrals", field: "studentUid" },
  { collection: "referrals", field: "teacherUid" },
  { collection: "referral_codes", field: "teacherUid" },
  // Public result cards at /s/<token> carry the sharer's first name and band
  // and are readable by anyone holding the link — left behind, they keep
  // publishing a deleted account's score under its name.
  { collection: "shared_results", field: "ownerUid" },
  // The account's own invite code. Its profile (which names the code) goes
  // above; a code row left behind would keep minting trials for nobody.
  { collection: "invite_codes", field: "ownerUid" },
];

/**
 * Uids seen in this database are Firebase's `[A-Za-z0-9]{28}` *and* Telegram's
 * `telegram:<digits>` — the colon is why this is a character class rather than
 * `isAlphanumeric`. Getting that wrong would have refused to delete exactly
 * the accounts App Store 5.1.1(v) is about, since Telegram sign-in is the flow
 * that mints an account without anyone asking for one.
 *
 * `_` and `%` are excluded on purpose: the value is interpolated into a `LIKE`
 * pattern below, where either would widen the match from one account to many.
 * No uid in this database contains them, so rejecting is safe; matching them
 * literally would need an ESCAPE clause and a reason to want one.
 */
function safeUid(uid: string): boolean {
  return /^[A-Za-z0-9:.@-]{1,128}$/.test(uid);
}

/**
 * Telegram accounts carry a second row keyed by the bare Telegram user id
 * (`loginUsers/<n>`), which no uid field points at. Derived rather than
 * queried because the uid *is* the mapping.
 */
function telegramUserDocId(uid: string): string | null {
  const m = /^telegram:(\d+)$/.exec(uid);
  return m ? m[1] : null;
}

/**
 * Expire `__session` the same way `DELETE /api/auth/session` does. Kept in
 * step with that route: same name, path and flags, or the browser keeps the
 * old cookie alongside the empty one.
 */
function clearSessionCookie(response: NextResponse) {
  response.cookies.set("__session", "", {
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    sameSite: "lax",
  });
}

export async function POST(req: Request) {
  // `checkRevoked` costs a round trip to Firebase and is worth it exactly
  // here: this is the most destructive thing the API can do, and a session
  // cookie revoked minutes ago must not be able to spend it.
  const user = await getUser({ checkRevoked: true });
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "account.delete",
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) return limited;

  const uid = user.uid;
  if (!safeUid(uid)) {
    return apiError(new Error(`refusing to delete on uid ${uid}`), "Could not delete the account");
  }

  try {
    const documentsDeleted = await withTransaction(async (client) => {
      const count = async (text: string, params: unknown[]) => {
        const rows = await client.query<{ n: string }>(
          `WITH d AS (${text} RETURNING 1) SELECT count(*)::text AS n FROM d`,
          params,
        );
        return Number(rows[0]?.n ?? 0);
      };

      let rows = 0;
      rows += await count(
        `DELETE FROM documents WHERE collection = ANY($1) AND id = $2`,
        [UID_KEYED as unknown as string[], uid],
      );
      // Every subcollection under this profile, including ones added later.
      rows += await count(`DELETE FROM documents WHERE collection LIKE $1`, [`profiles/${uid}/%`]);

      for (const { collection, field } of UID_IN_BODY) {
        rows += await count(
          `DELETE FROM documents WHERE collection = $1 AND data ->> $2 = $3`,
          [collection, field, uid],
        );
      }

      const telegramId = telegramUserDocId(uid);
      if (telegramId) {
        rows += await count(`DELETE FROM documents WHERE collection = $1 AND id = $2`, [
          "loginUsers",
          telegramId,
        ]);
      }

      return rows;
    });

    // Outside the transaction and last — see the note on order above.
    try {
      // Revoke before delete: this is what makes the still-issued session
      // cookie fail on every route that passes `checkRevoked: true`.
      await adminAuth.revokeRefreshTokens(uid);
      await adminAuth.deleteUser(uid);
    } catch (err: unknown) {
      // Already gone is the outcome we wanted. Anything else is a real
      // failure and the caller must hear it, because the login still works.
      const code = (err as { code?: string } | null)?.code;
      if (code !== "auth/user-not-found") throw err;
    }

    const response = NextResponse.json({ ok: true, documentsDeleted });
    clearSessionCookie(response);
    return response;
  } catch (err) {
    return apiError(err, "Could not delete the account");
  }
}
