import { NextResponse } from "next/server";
import { mintLinkedCustomToken, mintTelegramCustomToken } from "@/lib/telegram/auth-token";
import { verifyInitData, type InitDataFailure } from "@/lib/telegram/init-data";
import { bindTelegramChat, findUidByChat } from "@/lib/telegram/link";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Sign-in for the Telegram Mini App.
 *
 * The Mini App has no login screen and must not grow one: Telegram has
 * already authenticated the person before the webview opens, and asking them
 * to type an email inside a chat app is asking them to prove something the
 * host already proved. So the shell posts `window.Telegram.WebApp.initData`
 * here once on open, and gets back the same Firebase custom token the 6-digit
 * code path mints — which means the phone, the browser and the Mini App all
 * land on **one** account, `telegram:<id>`, rather than three.
 *
 * The client finishes the exchange itself (`signInWithCustomToken`, then
 * `POST /api/auth/session`) because only Firebase's client SDK can turn a
 * custom token into the ID token `createSessionCookie` needs. This route's
 * whole job is: prove the initData, mint the token, and bind the chat.
 *
 * **Binding the chat is done here rather than left to the bot**, because a
 * Mini App opened from the bot's own chat already carries the chat id, and a
 * reader who has signed in but never sent `/start` would otherwise have an
 * account with no reminder channel — the one feature that brings them back.
 * It is skipped when the chat already belongs to a *different* account, since
 * re-pointing someone else's reminders is not a side effect a sign-in gets to
 * have.
 */

const MESSAGE: Record<InitDataFailure, string> = {
  "missing-token":
    "Telegram sign-in is not configured on this server. / Telegram orqali kirish sozlanmagan.",
  malformed: "That sign-in data is not readable. Reopen the app from Telegram.",
  "bad-signature": "That sign-in data could not be verified. Reopen the app from Telegram.",
  expired: "This session is too old. Close the app and open it again.",
  "no-user": "Telegram did not say who you are. Reopen the app from Telegram.",
};

/** A configuration fault is ours (500); everything else is the caller's (401). */
const STATUS: Record<InitDataFailure, number> = {
  "missing-token": 500,
  malformed: 400,
  "bad-signature": 401,
  expired: 401,
  "no-user": 401,
};

export async function POST(request: Request) {
  // Forging initData means forging an HMAC, so the budget is about replay and
  // noise rather than brute force — generous enough that a flaky connection
  // reopening the app a few times is never the thing that locks someone out.
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.miniapp",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let initData: unknown;
  try {
    ({ initData } = (await request.json()) as { initData?: unknown });
  } catch {
    return NextResponse.json({ error: MESSAGE.malformed }, { status: 400 });
  }
  if (typeof initData !== "string") {
    return NextResponse.json({ error: MESSAGE.malformed }, { status: 400 });
  }

  const result = verifyInitData(initData);
  if (!result.ok) {
    if (result.reason === "missing-token") {
      console.error("TELEGRAM_BOT_TOKEN is not set — Mini App sign-in cannot work.");
    }
    return NextResponse.json(
      { error: MESSAGE[result.reason], reason: result.reason },
      { status: STATUS[result.reason] },
    );
  }

  const { user, chatId } = result;
  const autoUid = `telegram:${user.id}`;

  try {
    /*
     * **An existing account wins.**
     *
     * Minting `telegram:<id>` unconditionally is how the same person ends up
     * with two accounts: one made on the website with Google or an email, and
     * a second, empty one the first time they open the Mini App — two XP
     * totals, two streaks, two plans. If this Telegram id has been claimed by
     * a real account (`/api/auth/telegram/claim`, or the reminder link, both
     * of which required being signed in as it), that account is the answer.
     *
     * The lookup is by the *private chat* id, which for a one-to-one
     * conversation is the user's own Telegram id — the same key
     * `bindTelegramChat` writes under.
     */
    const linked = await findUidByChat(user.id).catch(() => null);
    if (linked && linked !== autoUid) {
      const token = await mintLinkedCustomToken(linked, user.id);
      if (token) {
        return NextResponse.json(
          { customToken: token, user: { uid: linked, linked: true } },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      // The link pointed at a deleted account; fall through and mint the
      // ordinary Telegram identity rather than refusing to sign anyone in.
    }

    const uid = autoUid;
    const customToken = await mintTelegramCustomToken({
      telegramId: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      photoUrl: user.photoUrl,
    });

    if (chatId) {
      // Never re-point a chat that belongs to someone else. `findUidByChat`
      // answering null means "unbound", which is the case worth binding.
      const owner = await findUidByChat(chatId).catch(() => null);
      if (owner === null || owner === uid) {
        await bindTelegramChat(uid, chatId, { username: user.username ?? null }).catch(
          // A reminder that failed to bind is not a reason to refuse a
          // sign-in — the reminder card on Profile can still do it later.
          (e) => console.error("Mini App chat bind failed", e),
        );
      }
    }

    return NextResponse.json(
      {
        customToken,
        user: {
          uid,
          firstName: user.firstName,
          lastName: user.lastName ?? null,
          username: user.username ?? null,
          photoUrl: user.photoUrl ?? null,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Mini App sign-in error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
