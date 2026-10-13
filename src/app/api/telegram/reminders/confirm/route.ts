import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { approvePendingLink } from "@/lib/telegram/link";

export const dynamic = "force-dynamic";

/**
 * POST — the owner's Approve on the link handshake.
 *
 * The bot's Confirm button proved who owns the Telegram; this session proves
 * who owns the account, and `approvePendingLink` stamps `confirmedAt` only
 * when both halves name the same pair. The stamp is what lets the Mini App
 * open this account (`findConfirmedUidByChat`) — which is exactly why it must
 * not be mintable from inside Telegram alone: before this split, whoever
 * opened a leaked link URL and pressed Confirm first walked away with a
 * session for the whole account.
 *
 * `checkRevoked` because this is an account-security decision, the same tier
 * as payments and account changes.
 *
 * There is no decline here: "this wasn't me" is the existing DELETE on
 * `/api/telegram/reminders`, which unlinks the chat entirely.
 */
export async function POST(req: Request) {
  const user = await getUser({ checkRevoked: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "telegram.link.approve",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const approved = await approvePendingLink(user.uid);
  if (!approved) {
    return NextResponse.json({ error: "Nothing to approve" }, { status: 409 });
  }
  return NextResponse.json({ approved: true });
}
