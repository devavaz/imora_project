import { NextResponse } from "next/server";
import { createHash, createHmac } from "crypto";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

/**
 * Handles both Telegram Login Widget format (flat JSON) and
 * Mini App initData format (URL-encoded query string).
 */
export async function POST(request: Request) {
  // Bucket per-IP since the caller is unauthenticated. Honest users hit this
  // at most once per session; anything beyond a handful per minute is abuse
  // or a bot poking at signature verification.
  const limited = checkRateLimit(callerKey(request), {
    scope: "auth.telegram",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const data = await request.json();

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return NextResponse.json({ error: "Bot token not configured" }, { status: 500 });
    }

    let telegramId: string;
    let firstName: string;
    let lastName: string | undefined;
    let username: string | undefined;
    let photoUrl: string | undefined;

    if (data.initData) {
      // ── Mini App initData format ──
      // initData is a URL-encoded query string from window.Telegram.WebApp.initData
      const params = new URLSearchParams(data.initData as string);
      const hash = params.get("hash");
      if (!hash) {
        return NextResponse.json({ error: "Missing hash" }, { status: 401 });
      }

      // Build data_check_string: sorted key=value pairs (excluding hash), joined by \n
      params.delete("hash");
      const dataCheckString = Array.from(params.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join("\n");

      // Mini App uses HMAC-SHA256("WebAppData", bot_token) as the secret key
      const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
      const expectedHash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

      if (expectedHash !== hash) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
      }

      const authDate = params.get("auth_date");
      if (authDate && Date.now() / 1000 - Number(authDate) > 86400) {
        return NextResponse.json({ error: "Auth data expired" }, { status: 401 });
      }

      // Parse user object from the "user" param
      const userJson = params.get("user");
      if (!userJson) {
        return NextResponse.json({ error: "Missing user data" }, { status: 401 });
      }
      let user;
      try {
        user = JSON.parse(userJson);
      } catch {
        return NextResponse.json({ error: "Invalid user data" }, { status: 401 });
      }
      telegramId = String(user.id);
      firstName = user.first_name;
      lastName = user.last_name;
      username = user.username;
      photoUrl = user.photo_url;
    } else {
      // ── Login Widget format (flat JSON) ──
      const { hash, ...fields } = data as Record<string, string>;

      const secretKey = createHash("sha256").update(botToken).digest();
      const dataCheckString = Object.keys(fields)
        .sort()
        .map((key) => `${key}=${fields[key]}`)
        .join("\n");
      const expectedHash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

      if (expectedHash !== hash) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
      }

      if (Date.now() / 1000 - Number(fields.auth_date) > 86400) {
        return NextResponse.json({ error: "Auth data expired" }, { status: 401 });
      }

      telegramId = fields.id;
      firstName = fields.first_name;
      lastName = fields.last_name;
      username = fields.username;
      photoUrl = fields.photo_url;
    }

    if (!firstName) {
      return NextResponse.json({ error: "Missing user name" }, { status: 400 });
    }

    // Create a Firebase custom token tied to the Telegram user ID
    const uid = `telegram:${telegramId}`;
    const displayName = lastName ? `${firstName} ${lastName}` : firstName;

    // Ensure the Firebase user record exists with the right profile *before* the
    // client signs in with the custom token. The previous version called
    // updateUser() unconditionally; on first sign-in the user didn't exist yet
    // and the call silently failed, so displayName/photoURL never landed on the
    // auth record.
    try {
      await adminAuth.getUser(uid);
      await adminAuth.updateUser(uid, {
        displayName,
        photoURL: photoUrl ?? undefined,
      });
    } catch {
      await adminAuth.createUser({
        uid,
        displayName,
        photoURL: photoUrl ?? undefined,
      });
    }

    const customToken = await adminAuth.createCustomToken(uid, {
      telegram_id: telegramId,
      display_name: displayName,
      username: username ?? null,
      photo_url: photoUrl ?? null,
    });

    return NextResponse.json({ customToken });
  } catch (error) {
    console.error("Telegram auth error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
