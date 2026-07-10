import { NextResponse } from "next/server";
import { DateTime } from "luxon";
import { adminDb } from "@/lib/firebase/admin";
import { sendTodaysPlan, DEFAULT_HOUR, DEFAULT_TZ } from "@/lib/telegram/daily";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily reminder dispatcher. Meant to run **hourly** from a scheduler (Vercel
 * Cron, Cloudflare Cron Trigger, or an external pinger) — every user gets sent
 * only in the hour that matches their local reminder time, so one hourly job
 * covers all timezones.
 *
 * Auth: send `Authorization: Bearer <CRON_SECRET>` (or `?key=<CRON_SECRET>`).
 * Idempotent per local day via `telegramLastSentDate`, so a double-fire or a
 * retry won't double-send.
 */
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed — no secret configured, no sending
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("key") === secret;
}

async function run(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Optional ?hour= override for manual testing (ignore the local-hour gate).
  const forceHour = new URL(req.url).searchParams.get("force") === "1";

  const snap = await adminDb
    .collection("profiles")
    .where("telegramRemindersEnabled", "==", true)
    .get();

  let considered = 0;
  let sent = 0;
  const errors: string[] = [];

  for (const doc of snap.docs) {
    const p = doc.data() as Record<string, unknown>;
    if (!p.telegramChatId) continue;
    considered++;

    const tz = (p.telegramTimezone as string) || DEFAULT_TZ;
    const hour = typeof p.telegramReminderHour === "number" ? p.telegramReminderHour : DEFAULT_HOUR;
    const now = DateTime.now().setZone(tz);
    const localDate = now.toISODate() as string;

    // Right hour in the user's timezone, and not already sent today.
    if (!forceHour && now.hour !== hour) continue;
    if (p.telegramLastSentDate === localDate) continue;

    try {
      const res = await sendTodaysPlan(doc.id, { force: false });
      // Stamp the day even on a quiet (no-task) day so we don't re-check hourly.
      await adminDb.collection("profiles").doc(doc.id).set(
        { telegramLastSentDate: localDate },
        { merge: true },
      );
      if (res.sent) sent++;
    } catch (e) {
      errors.push(`${doc.id}: ${(e as Error).message}`);
    }
  }

  return NextResponse.json({ ok: true, considered, sent, errors });
}

export async function GET(req: Request) {
  return run(req);
}

// POST supported too, so schedulers that only do POST work without config.
export async function POST(req: Request) {
  return run(req);
}
