import { NextResponse } from "next/server";
import { DateTime } from "luxon";
import { db } from "@/lib/db";
import { sendTodaysPlan, DEFAULT_HOUR, DEFAULT_TZ } from "@/lib/telegram/daily";
import { admissionNudgeDue } from "@/lib/telegram/admission-format";
import { sendAdmissionPlan } from "@/lib/telegram/admission";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily reminder dispatcher. Meant to run **hourly** from a scheduler (Vercel
 * Cron, Cloudflare Cron Trigger, or an external pinger) — every user gets sent
 * only in the hour that matches their local reminder time, so one hourly job
 * covers all timezones.
 *
 * Auth: send `Authorization: Bearer <CRON_SECRET>` only.
 * (Query-string secrets leak via logs/proxies — not accepted.)
 * Idempotent per local day via `telegramLastSentDate`, so a double-fire or a
 * retry won't double-send.
 *
 * Scales past the 60s function budget: profiles are paged by id and each page
 * is sent with bounded concurrency. If the time budget runs out mid-sweep the
 * response carries `{ done: false, cursor }` — re-invoke with `?cursor=<id>`
 * to continue where it left off (the per-day stamp makes overlap harmless).
 */
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed — no secret configured, no sending
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

const PAGE_SIZE = 200;
const CONCURRENCY = 10;
// Leave headroom under maxDuration for the in-flight batch + response.
const TIME_BUDGET_MS = 45_000;

async function run(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  // Optional ?force=1 override for manual testing (ignore the local-hour gate).
  const forceHour = url.searchParams.get("force") === "1";
  // Optional ?cursor=<profile id> to resume a sweep the budget cut short.
  let cursor = url.searchParams.get("cursor") ?? undefined;

  const startedAt = Date.now();
  let considered = 0;
  let sent = 0;
  let done = true;
  const errors: string[] = [];

  const sendOne = async (uid: string, localDate: string, profile: Record<string, unknown>) => {
    const res = await sendTodaysPlan(uid, { force: false, profile });

    // The admission nudge rides the same sweep but on its own clock: a
    // checklist of visa steps and portal deadlines does not move daily, and a
    // reminder that arrives every morning saying the same six things is one the
    // reader learns to swipe away. `admissionNudgeDue` reads only the two
    // scalars the plan API mirrors onto the profile, so the users who are not
    // due cost nothing here — the plan document is read only for the few who
    // are. It is a separate message rather than a section of the morning one
    // because the two are in different languages; see `telegram/admission`.
    const stamp: Record<string, unknown> = {};
    if (admissionNudgeDue(profile, localDate)) {
      const nudge = await sendAdmissionPlan(uid, { profile });
      if (nudge.sent) stamp.admissionNudgeDate = localDate;
    }

    // Stamp the day even on a quiet (no-task) day so we don't re-check hourly —
    // but not on a failed send, or a Telegram blip costs the reminder for the
    // whole day and a `?force=1` re-run has nothing left to retry.
    if (res.reason !== "send-failed") stamp.telegramLastSentDate = localDate;
    if (Object.keys(stamp).length > 0) {
      await db.collection("profiles").doc(uid).set(stamp, { merge: true });
    }
    return res.sent;
  };

  pages: while (true) {
    let query = db
      .collection("profiles")
      .where("telegramRemindersEnabled", "==", true)
      .orderBy("__name__")
      .limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);

    const snap = await query.get();
    if (snap.empty) break;
    // Where the *next* page starts, once this page is fully sent. Held back
    // from `cursor` until then: `cursor` is the resume point handed to the
    // caller, and advancing it to the end of the page before sending meant a
    // budget break mid-page resumed *past* everyone still unsent — up to 199
    // readers silently losing that day's reminder, since nothing stamped them
    // either. `cursor` now only ever names someone already dealt with.
    const pageEnd = snap.docs[snap.docs.length - 1].id;

    // Gate to users who are due right now, before spending any send time.
    const due: { uid: string; localDate: string; profile: Record<string, unknown> }[] = [];
    for (const doc of snap.docs) {
      const p = doc.data() as Record<string, unknown>;
      if (!p.telegramChatId) continue;
      considered++;

      const tz = (p.telegramTimezone as string) || DEFAULT_TZ;
      const hour =
        typeof p.telegramReminderHour === "number" &&
        p.telegramReminderHour >= 0 &&
        p.telegramReminderHour <= 23
          ? Math.floor(p.telegramReminderHour)
          : DEFAULT_HOUR;
      const now = DateTime.now().setZone(tz);
      const localDate = now.toISODate() as string;

      // Right hour in the user's timezone, and not already sent today.
      if (!forceHour && now.hour !== hour) continue;
      if (p.telegramLastSentDate === localDate) continue;
      due.push({ uid: doc.id, localDate, profile: p });
    }

    // Send in bounded concurrent batches so one slow Telegram call doesn't
    // serialize the whole sweep, and one failure doesn't stop the rest.
    for (let i = 0; i < due.length; i += CONCURRENCY) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) {
        done = false;
        break pages;
      }
      const batch = due.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map(({ uid, localDate, profile }) => sendOne(uid, localDate, profile)),
      );
      results.forEach((r, j) => {
        if (r.status === "fulfilled") {
          if (r.value) sent++;
        } else {
          errors.push(`${batch[j].uid}: ${(r.reason as Error)?.message ?? r.reason}`);
        }
      });
      // Everyone up to here has been attempted (and stamped, unless the send
      // itself failed). Anyone between them and the next due reader is not due
      // and costs only a re-read to skip.
      cursor = batch[batch.length - 1].uid;
    }

    cursor = pageEnd;
    if (snap.docs.length < PAGE_SIZE) break;
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      done = false;
      break;
    }
  }

  return NextResponse.json(
    done
      ? { ok: true, considered, sent, errors, done }
      : { ok: true, considered, sent, errors, done, cursor },
  );
}

export async function GET(req: Request) {
  return run(req);
}

// POST supported too, so schedulers that only do POST work without config.
export async function POST(req: Request) {
  return run(req);
}
