import "server-only";
import { adminAuth } from "@/lib/firebase/admin";

/** Five days — the lifetime `POST /api/auth/session` gives the `__session` cookie. */
export const MINIAPP_SESSION_MS = 60 * 60 * 24 * 5 * 1000;

const SIGN_IN_URL = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken";

/**
 * Turn a Firebase custom token into a session cookie *value*, entirely on the
 * server.
 *
 * The web does this in two hops — the browser's Firebase SDK trades the custom
 * token for an ID token, then posts that to `/api/auth/session`. The Mini App
 * has no Firebase SDK and, inside Telegram Web's cross-site iframe, no cookie
 * jar either, so the same trade happens here and the result goes back in a
 * response body for the client to send as `Authorization: Bearer` (see
 * `lib/auth-server.ts`).
 *
 * `createSessionCookie` only accepts an ID token minted in the last five
 * minutes; the one from this call is seconds old.
 */
export async function sessionFromCustomToken(
  customToken: string,
): Promise<{ token: string; expiresAt: number }> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) throw new Error("NEXT_PUBLIC_FIREBASE_API_KEY is not set");

  const res = await fetch(`${SIGN_IN_URL}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    // A sign-in the reader is watching a spinner for; Google answers this in
    // a few hundred ms or not at all.
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    // Google's error body names the cause (`API_KEY_HTTP_REFERRER_BLOCKED`,
    // `INVALID_CUSTOM_TOKEN`, …) and carries no secret — the key is in the
    // URL, never echoed. Without it this failure is a bare status code.
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`signInWithCustomToken ${res.status}: ${detail}`);
  }
  const { idToken } = (await res.json()) as { idToken?: unknown };
  if (typeof idToken !== "string" || !idToken) {
    throw new Error("signInWithCustomToken returned no idToken");
  }

  const expiresAt = Date.now() + MINIAPP_SESSION_MS;
  const token = await adminAuth.createSessionCookie(idToken, { expiresIn: MINIAPP_SESSION_MS });
  return { token, expiresAt };
}
