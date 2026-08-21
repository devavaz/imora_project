import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { db } from "@/lib/db";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

/**
 * Exchanges a 6-digit login code for a Firebase custom token.
 *
 * The code is minted by the Telegram bot (get9-admin project) when the user
 * sends /login. The bot writes a `loginCodes/{code}` document; here we verify
 * it, burn it (single-use, via transaction), and mint the same custom token the
 * Mini App path produces so the client can `signInWithCustomToken`.
 *
 * Expected `loginCodes/{code}` shape:
 *   { telegramId, firstName, lastName?, username?, photoUrl?,
 *     expiresAt: <ms epoch>, consumed: boolean }
 */
export async function POST(request: Request) {
  // Brute-forcing a 6-digit code is the obvious attack, so keep the per-IP
  // budget tight. An honest user types one code, maybe fat-fingers it once.
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.telegram.code",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { code } = await request.json();

    if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Botdan olgan 6 xonali kodni kiriting. / Enter the 6-digit code from the bot." },
        { status: 400 },
      );
    }

    const ref = db.collection("loginCodes").doc(code);

    // Transaction so a code can only ever be consumed once, even under a race.
    let payload: {
      telegramId: string;
      firstName: string;
      lastName?: string;
      username?: string;
      photoUrl?: string;
    };
    try {
      payload = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error("INVALID");

        const d = snap.data() as Record<string, unknown>;
        if (d.consumed) throw new Error("USED");
        if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) throw new Error("EXPIRED");
        if (!d.telegramId || !d.firstName) throw new Error("INVALID");

        tx.update(ref, { consumed: true, consumedAt: Date.now() });

        return {
          telegramId: String(d.telegramId),
          firstName: String(d.firstName),
          lastName: d.lastName ? String(d.lastName) : undefined,
          username: d.username ? String(d.username) : undefined,
          photoUrl: d.photoUrl ? String(d.photoUrl) : undefined,
        };
      });
    } catch (e) {
      const reason = e instanceof Error ? e.message : "INVALID";
      const msg =
        reason === "USED"
          ? "Bu kod allaqachon ishlatilgan. Yangi kod uchun /login yuboring. / That code was already used. Send /login again."
          : reason === "EXPIRED"
            ? "Kod muddati tugadi. Yangi kod uchun /login yuboring. / Code expired. Send /login again."
            : "Noto'g'ri kod. Raqamlarni tekshirib qaytadan urining. / Invalid code. Check the digits and try again.";
      return NextResponse.json({ error: msg }, { status: 401 });
    }

    // ── Mint the Firebase custom token (mirrors /api/auth/telegram) ──
    const uid = `telegram:${payload.telegramId}`;
    const displayName = payload.lastName
      ? `${payload.firstName} ${payload.lastName}`
      : payload.firstName;

    try {
      await adminAuth.getUser(uid);
      await adminAuth.updateUser(uid, {
        displayName,
        photoURL: payload.photoUrl ?? undefined,
      });
    } catch {
      await adminAuth.createUser({
        uid,
        displayName,
        photoURL: payload.photoUrl ?? undefined,
      });
    }

    const customToken = await adminAuth.createCustomToken(uid, {
      telegram_id: payload.telegramId,
      display_name: displayName,
      username: payload.username ?? null,
      photo_url: payload.photoUrl ?? null,
    });

    return NextResponse.json({ customToken });
  } catch (error) {
    console.error("Telegram code auth error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
