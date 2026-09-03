import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyInitData } from "@/lib/telegram/init-data";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Long enough to sign in with Google on a phone, short enough to matter. */
const TTL_MS = 15 * 60_000;

/**
 * Step one of claiming an existing account from the Mini App.
 *
 * The Mini App cannot run Google sign-in itself: `signInWithPopup` needs a
 * popup Telegram blocks, and `signInWithRedirect` is broken inside the
 * cross-origin iframe Telegram Desktop uses. So the reader is sent out to the
 * website — through `WebApp.openLink`, which opens Telegram's own browser with
 * a way back — and signs in there with whatever the site offers, Google
 * included.
 *
 * This route mints the one-time token that carries *which Telegram person* is
 * asking, so the website does not have to be handed `initData` in a URL where
 * it would sit in browser history. Same shape as the reminder link token, in
 * the opposite direction: that one proves an account and is burned by the bot;
 * this one proves a Telegram id and is burned by the website.
 */
export async function POST(request: Request) {
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.claim-token",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let initData: unknown;
  try {
    ({ initData } = (await request.json()) as { initData?: unknown });
  } catch {
    return NextResponse.json({ error: "Unreadable request" }, { status: 400 });
  }
  if (typeof initData !== "string") {
    return NextResponse.json({ error: "Unreadable request" }, { status: 400 });
  }

  const result = verifyInitData(initData);
  if (!result.ok) {
    return NextResponse.json(
      { error: "Reopen the app from Telegram and try again." },
      { status: result.reason === "missing-token" ? 500 : 401 },
    );
  }

  const token = randomBytes(16).toString("hex");
  const expiresAt = Date.now() + TTL_MS;
  await db.collection("telegramLinks").doc(token).set({
    // Deliberately NOT a uid: this token says who is asking, not what they
    // may have. The uid comes from whoever is signed in when it is burned.
    telegramId: result.user.id,
    kind: "claim",
    expiresAt,
    ttlAt: new Date(expiresAt).toISOString(),
    consumed: false,
  });

  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://www.imora.uz").replace(/\/+$/, "");
  return NextResponse.json(
    { url: `${base}/link/telegram?t=${token}`, expiresInMs: TTL_MS },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
