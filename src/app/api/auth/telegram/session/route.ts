import { NextResponse } from "next/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { mintTelegramCustomToken } from "@/lib/telegram/auth-token";
import {
  claimLoginSession,
  createLoginSession,
  describeCaller,
  isValidNonce,
} from "@/lib/telegram/login-session";
import { TELEGRAM_BOT_USERNAME } from "@/lib/telegram";

/**
 * One-tap Telegram sign-in, browser side.
 *
 *   POST → mint a nonce + the `t.me/<bot>?start=auth_<nonce>` deep link
 *   GET  → poll that nonce; returns a Firebase custom token once the user has
 *          pressed Confirm in the bot (see /api/bot/telegram)
 *
 * The nonce is 128 bits of CSPRNG, so the GET needs no auth of its own — but
 * approval still requires the explicit button press in Telegram, which is what
 * stops a forwarded deep link from signing in the attacker's browser.
 */

export async function POST(request: Request) {
  // A minted nonce is cheap but not free (one row + a bot round trip if used).
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.session.start",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { nonce, expiresAt } = await createLoginSession(describeCaller(request));
    return NextResponse.json({
      nonce,
      expiresAt,
      url: `https://t.me/${TELEGRAM_BOT_USERNAME}?start=auth_${nonce}`,
    });
  } catch (error) {
    console.error("Telegram session start error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  // The client polls every ~1.5s for up to 5 minutes, so this ceiling has to
  // clear ~40/min per tab with room for a couple of tabs.
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.session.poll",
    limit: 180,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const nonce = new URL(request.url).searchParams.get("nonce");
  if (!isValidNonce(nonce)) {
    return NextResponse.json({ status: "expired" });
  }

  try {
    const result = await claimLoginSession(nonce);
    if (result.status !== "approved") {
      return NextResponse.json({ status: result.status });
    }
    const customToken = await mintTelegramCustomToken(result.identity);
    return NextResponse.json({ status: "approved", customToken });
  } catch (error) {
    console.error("Telegram session poll error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
