import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { mintTelegramCustomToken } from "@/lib/telegram/auth-token";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

/**
 * Exchanges a 6-digit login code for a Firebase custom token.
 *
 * The code is minted by the Telegram bot (get9-admin project) when the user
 * sends /login. The bot writes a `loginCodes/{code}` document; here we verify
 * it, burn it (single-use, via transaction), and mint a custom token so the
 * client can `signInWithCustomToken`.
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
    // Shared, and the clearest case for it: this budget is the entire wall
    // against guessing a 6-digit code. Counted per instance it is 10/min times
    // however many are warm, and the wall weakens with traffic.
    shared: true,
  });
  if (limited) return limited;

  // The per-IP budget above is no wall against a botnet: with N live codes,
  // each guess from a fresh address wins with probability N/900k. One global
  // bucket caps the whole world's guessing rate at a ceiling honest sign-ins
  // (a handful a minute) never reach.
  const globalLimited = await checkRateLimit("global", {
    scope: "auth.telegram.code.global",
    limit: 300,
    windowMs: 60_000,
    shared: true,
  });
  if (globalLimited) return globalLimited;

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

    // ── Mint the Firebase custom token (shared with the one-tap flow) ──
    const customToken = await mintTelegramCustomToken(payload);

    return NextResponse.json({ customToken });
  } catch (error) {
    console.error("Telegram code auth error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
