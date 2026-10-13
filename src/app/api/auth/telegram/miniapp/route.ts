import { NextResponse } from "next/server";
import type { UserRecord } from "firebase-admin/auth";
import { apiError } from "@/lib/api-error";
import { adminAuth } from "@/lib/firebase/admin";
import { findConfirmedUidByChat } from "@/lib/telegram/link";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { mintTelegramCustomToken } from "@/lib/telegram/auth-token";
import { INIT_DATA_MAX, validateInitData } from "@/lib/telegram/init-data";
import { sessionFromCustomToken } from "@/lib/telegram/miniapp-session";

export const dynamic = "force-dynamic";

/**
 * Sign-in for the Telegram Mini App.
 *
 *   POST { initData }  →  { token, expiresAt, user: { uid, name, photoUrl } }
 *
 * `initData` is the string Telegram signs with the bot token when it opens
 * the Mini App; validating it (`lib/telegram/init-data.ts`) is the whole
 * proof of identity, with no code to type and no button to confirm. `token`
 * is a Firebase session cookie *value*, returned in the body and never set as
 * a cookie: Telegram Web and Desktop show a Mini App in a cross-site iframe,
 * where a `SameSite=Lax` cookie is neither stored nor sent. The client keeps
 * it and sends `Authorization: Bearer <token>`, which `getUser()` accepts.
 *
 * ## Which account
 *
 * `telegram:<id>` — the uid the 6-digit code and the one-tap flows mint, so
 * one person is one account across all three — unless this Telegram user has
 * *confirmed* a link to another account, in which case that one.
 *
 * That exception is for the student who signed up on the website with Google
 * or email and then linked Telegram: without it the Mini App would open a
 * second, empty account beside the one holding their plan. It rests entirely
 * on `findConfirmedUidByChat`, which trusts only a binding both sides have
 * proved: the Telegram user pressed Confirm on a bot message naming the
 * account, and the account's owner, signed in on the web, pressed Approve
 * (`approvePendingLink`). Anything less is not followed — a bare tap, or a
 * bot Confirm alone, proves who owns the Telegram but not who owns the
 * account, and a leaked link URL puts a stranger on that Confirm button.
 *
 * The linked account is checked against Firebase Auth on every sign-in, so a
 * deleted or disabled one falls back to `telegram:<id>` instead of minting a
 * session for nobody. Its name and photo are its own; Telegram's are not
 * written over them.
 */

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/**
 * The Firebase account a confirmed link points at, or null when it is gone or
 * disabled. Only "no such user" means gone: any other failure is thrown, so a
 * Firebase hiccup is a 500 the client retries and not a quiet sign-in to the
 * wrong, empty account.
 */
async function linkedAccount(uid: string): Promise<UserRecord | null> {
  try {
    const record = await adminAuth.getUser(uid);
    return record.disabled ? null : record;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "auth/user-not-found") return null;
    throw err;
  }
}

export async function POST(request: Request) {
  // Unsigned junk costs one HMAC to refuse, so this first budget only has to
  // stop a flood — it is not what protects an account (the signature is). It
  // is per instance and generous on purpose: the Mini App reaches this route
  // through its own deployment's rewrite, and if that hop hides the phone's
  // address every reader shares one key here.
  const flooded = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.miniapp",
    limit: 120,
    windowMs: 60_000,
  });
  if (flooded) return flooded;

  let initData: unknown;
  try {
    initData = ((await request.json()) as { initData?: unknown } | null)?.initData;
  } catch {
    return fail("initData is required", 400);
  }
  if (typeof initData !== "string" || !initData || initData.length > INIT_DATA_MAX) {
    return fail("initData is required", 400);
  }

  try {
    // Fail closed: with no token there is nothing to check a signature
    // against, and an HMAC keyed on "" is one anybody can compute.
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not set");

    const checked = validateInitData(initData, botToken, Date.now());
    if (!checked.ok) {
      return fail(
        checked.reason === "stale"
          ? "This Telegram session has expired. Close the app and open it again."
          : "Could not verify this Telegram session.",
        401,
      );
    }
    const tg = checked.user;
    const uid = `telegram:${tg.id}`;

    // The budget that matters: everything below is several Firebase round trips,
    // and a signed initData replays for 24 hours. Keyed on the Telegram id,
    // which by now cannot be forged or rotated, and shared across instances so
    // it holds whatever address the request arrived from.
    const limited = await checkRateLimit(callerKey(request, uid), {
      scope: "auth.telegram.miniapp.mint",
      limit: 10,
      windowMs: 60_000,
      shared: true,
    });
    if (limited) return limited;

    const tgName = tg.lastName ? `${tg.firstName} ${tg.lastName}` : tg.firstName;
    let user = { uid, name: tgName, photoUrl: tg.photoUrl ?? null };
    let customToken: string;

    const boundUid = await findConfirmedUidByChat(tg.id);
    const linked = boundUid && boundUid !== uid ? await linkedAccount(boundUid) : null;
    if (linked) {
      // No claims and no profile update: this account has its own name and
      // photo, and they are not Telegram's to replace.
      customToken = await adminAuth.createCustomToken(linked.uid);
      user = {
        uid: linked.uid,
        name: linked.displayName?.trim() || tgName,
        photoUrl: linked.photoURL ?? null,
      };
    } else {
      customToken = await mintTelegramCustomToken({
        telegramId: tg.id,
        firstName: tg.firstName,
        lastName: tg.lastName,
        username: tg.username,
        photoUrl: tg.photoUrl,
      });
    }
    const { token, expiresAt } = await sessionFromCustomToken(customToken);

    return NextResponse.json({ token, expiresAt, user }, { headers: NO_STORE });
  } catch (error) {
    const res = apiError(error, "Could not sign in");
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
}
