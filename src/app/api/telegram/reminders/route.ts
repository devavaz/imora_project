import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { deriveTelegramChatId } from "@/lib/telegram-server";
import { TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { DEFAULT_HOUR, DEFAULT_TZ } from "@/lib/telegram/daily";
import {
  bindTelegramChat,
  pendingLinkForChat,
  unbindTelegramChat,
  type PendingLink,
} from "@/lib/telegram/link";

export const dynamic = "force-dynamic";

// Reminder link tokens are one-shot and short-lived — long enough to switch to
// Telegram, tap Start and press Confirm, not long enough to be worth hijacking.
const LINK_TTL_MS = 15 * 60_000;

/**
 * An IANA zone Intl recognises, or the default — same check as the profile
 * route's `timezone` field. A junk zone stored here is due on every hourly
 * sweep, and Luxon turns it into a null date key inside `daily.ts`.
 */
function validTimezone(tz: unknown): string | null {
  if (typeof tz !== "string" || !tz || tz.length > 64) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

interface ReminderStatus {
  linked: boolean;
  enabled: boolean;
  hour: number;
  timezone: string;
  username: string | null;
  /**
   * A Telegram user pressed Confirm in the bot and is waiting for this
   * account's owner to press Approve on the web — the second half of the
   * link handshake (`lib/telegram/link.ts`). Null when there is nothing to
   * approve.
   */
  pendingConfirm: PendingLink | null;
}

function readStatus(
  p: Record<string, unknown>,
  pendingConfirm: PendingLink | null,
): ReminderStatus {
  return {
    linked: !!p.telegramChatId,
    enabled: p.telegramRemindersEnabled !== false && !!p.telegramChatId,
    hour: typeof p.telegramReminderHour === "number" ? p.telegramReminderHour : DEFAULT_HOUR,
    timezone: (p.telegramTimezone as string) || DEFAULT_TZ,
    username: (p.telegramUsername as string) ?? null,
    pendingConfirm,
  };
}

async function statusFor(uid: string): Promise<ReminderStatus> {
  const snap = await db.collection("profiles").doc(uid).get();
  const p = snap.data() ?? {};
  const pending = await pendingLinkForChat(uid, p.telegramChatId as string | undefined);
  return readStatus(p, pending);
}

// GET — current reminder status for the signed-in user.
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await statusFor(user.uid));
}

// POST — begin linking. For Telegram-login accounts we already know the chat id,
// so we bind it immediately. Otherwise we mint a one-time token and hand back a
// t.me deep link; the bot webhook asks the user to confirm the account and
// completes the bind on that button (`lib/telegram/link-token.ts`).
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "telegram.link",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as { timezone?: string };
  const timezone = validTimezone(body.timezone) ?? DEFAULT_TZ;

  // Fast path: the account itself is a Telegram identity — no handshake needed.
  const derivedChatId = deriveTelegramChatId(user.uid);
  if (derivedChatId) {
    await bindTelegramChat(user.uid, derivedChatId, { timezone });
    return NextResponse.json({ linked: true, method: "auto" });
  }

  // Slow path: mint a token bound to this uid; the bot burns it when the
  // Telegram user confirms (or declines) the prompt that /start shows.
  const token = randomBytes(16).toString("hex");
  const expiresAt = Date.now() + LINK_TTL_MS;
  await db.collection("telegramLinks").doc(token).set({
    uid: user.uid,
    timezone,
    expiresAt,
    ttlAt: new Date(expiresAt).toISOString(),
    consumed: false,
  });

  return NextResponse.json({
    linked: false,
    method: "deeplink",
    url: `https://t.me/${TELEGRAM_BOT_USERNAME}?start=link_${token}`,
    expiresInMs: LINK_TTL_MS,
  });
}

// PATCH — toggle reminders / change the send hour or timezone (never chat id).
export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "telegram.reminders.patch",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as {
    enabled?: boolean;
    hour?: number;
    timezone?: string;
  };

  const updates: Record<string, unknown> = {};
  if (typeof body.enabled === "boolean") updates.telegramRemindersEnabled = body.enabled;
  if (typeof body.hour === "number" && body.hour >= 0 && body.hour <= 23) {
    updates.telegramReminderHour = Math.floor(body.hour);
  }
  if (body.timezone !== undefined) {
    const tz = validTimezone(body.timezone);
    if (tz) updates.telegramTimezone = tz;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  await db.collection("profiles").doc(user.uid).set(updates, { merge: true });
  return NextResponse.json(await statusFor(user.uid));
}

// DELETE — unlink: forget the chat id and stop all reminders.
export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "telegram.reminders.delete",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  await unbindTelegramChat(user.uid);
  return NextResponse.json({ linked: false });
}
