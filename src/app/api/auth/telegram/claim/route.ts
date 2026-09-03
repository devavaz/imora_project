import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { bindTelegramChat, findUidByChat } from "@/lib/telegram/link";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Step two: burn the token and bind this Telegram id to the signed-in account.
 *
 * **Both halves are required, which is the whole security argument.** The
 * token proves the request began inside Telegram as a particular person (its
 * `initData` was verified when it was minted); the session proves the caller
 * owns the account being claimed. From then on
 * `/api/auth/telegram/miniapp` resolves that Telegram id to this uid, so the
 * Mini App opens on the reader's real account instead of a second empty one.
 *
 * Single-use via transaction, so a leaked link cannot be replayed onto someone
 * else's account.
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "auth.telegram.claim",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let token: unknown;
  try {
    ({ token } = (await request.json()) as { token?: unknown });
  } catch {
    return apiBadRequest("token is required");
  }
  if (typeof token !== "string" || !/^[0-9a-f]{32}$/.test(token)) {
    return apiBadRequest("token is required");
  }

  try {
    const ref = db.collection("telegramLinks").doc(token);
    const telegramId = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const d = snap.data() as Record<string, unknown>;
      if (d.consumed || d.kind !== "claim") return null;
      if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) return null;
      if (typeof d.telegramId !== "string") return null;
      tx.update(ref, { consumed: true, consumedAt: Date.now() });
      return d.telegramId;
    });

    if (!telegramId) {
      return NextResponse.json(
        { error: "That link has expired. Open the Mini App and try again." },
        { status: 410 },
      );
    }

    /*
     * Refuse to move a Telegram id off a *real* account.
     *
     * Both credentials being present makes a re-bind safe in principle, but it
     * would silently take the Mini App away from whoever holds the other
     * account, and they would find out by opening it. The auto-made
     * `telegram:<id>` identity is the exception — that one exists only because
     * nothing better did, and replacing it is the entire point.
     */
    const owner = await findUidByChat(telegramId).catch(() => null);
    if (owner && owner !== user.uid && owner !== `telegram:${telegramId}`) {
      return NextResponse.json(
        {
          error:
            "This Telegram account is already linked to a different Imora account. Unlink it there first.",
          reason: "taken",
        },
        { status: 409 },
      );
    }

    await bindTelegramChat(user.uid, telegramId);
    return NextResponse.json({ ok: true, uid: user.uid });
  } catch (error) {
    return apiError(error, "Could not link that Telegram account");
  }
}
