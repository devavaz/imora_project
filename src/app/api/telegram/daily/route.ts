import { NextResponse } from "next/server";
import { DateTime } from "luxon";
import { db } from "@/lib/db";
import { sameSecret } from "@/lib/same-secret";
import { sendTodaysPlan, DEFAULT_HOUR, DEFAULT_TZ } from "@/lib/telegram/daily";
import { admissionNudgeDue } from "@/lib/telegram/admission-format";
import { sendAdmissionPlan } from "@/lib/telegram/admission";
import { loadDueReminderPage, type ReminderRow } from "@/lib/telegram/due-profiles";
import { sweepExpired } from "@/lib/db/sweep";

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
 *
 * Each page holds only readers due about now (`loadDueReminderPage` computes
 * the local hour in SQL and projects four fields), not every enabled profile.
 * Once a day, at `SWEEP_UTC_HOUR`, the same wake also deletes expired rows
 * (`sweepExpired`), so housekeeping never costs a compute wake of its own.
 */
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed — no secret configured, no sending
  const auth = req.headers.get("authorization");
  return auth !== null && sameSecret(auth, `Bearer ${secret}`);
}

const PAGE_SIZE = 200;
const CONCURRENCY = 10;
// Leave headroom under maxDuration for the in-flight batch + response.
const TIME_BUDGET_MS = 45_000;
// 22:00 UTC is 03:00 in Tashkent — the quietest hour for most readers.
const SWEEP_UTC_HOUR = 22;
const SWEEP_BUDGET_MS = 10_000;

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

  const sendOne = async (uid: string, localDate: string) => {
    // Claim the day before sending, under the row lock. The page was read
    // before anyone was stamped, so two overlapping sweeps (a scheduler retry,
    // a manual `?force=1` during the hourly run) both saw every reader as due,
    // and stamping only after the send let both of them send.
    const ref = db.collection("profiles").doc(uid);
    const claim = await db.runTransaction(async (tx) => {
      const profile = (await tx.get(ref)).data() as Record<string, unknown> | undefined;
      if (!profile || profile.telegramRemindersEnabled !== true) return null;
      if (profile.telegramLastSentDate === localDate) return null;
      // The admission nudge rides the same sweep but on its own clock: a
      // checklist of visa steps and portal deadlines does not move daily, and a
      // reminder that arrives every morning saying the same six things is one the
      // reader learns to swipe away. `admissionNudgeDue` reads only the two
      // scalars the plan API mirrors onto the profile, so the users who are not
      // due cost nothing here — the plan document is read only for the few who
      // are. It is a separate message rather than a section of the morning one
      // because the two are in different languages; see `telegram/admission`.
      const nudgeDue = admissionNudgeDue(profile, localDate);
      tx.set(
        ref,
        { telegramLastSentDate: localDate, ...(nudgeDue ? { admissionNudgeDate: localDate } : {}) },
        { merge: true },
      );
      return {
        profile,
        nudgeDue,
        prevSent: profile.telegramLastSentDate ?? null,
        prevNudge: profile.admissionNudgeDate ?? null,
      };
    });
    if (!claim) return false;

    const res = await sendTodaysPlan(uid, { force: false, profile: claim.profile });
    const nudge = claim.nudgeDue
      ? await sendAdmissionPlan(uid, { profile: claim.profile })
      : null;

    // The day stays stamped even on a quiet (no-task) day so we don't re-check
    // hourly — but a failed send hands its claim back, or a Telegram blip costs
    // the reminder for the whole day and a `?force=1` re-run has nothing left
    // to retry.
    const unstamp: Record<string, unknown> = {};
    if (res.reason === "send-failed") unstamp.telegramLastSentDate = claim.prevSent;
    if (nudge && !nudge.sent) unstamp.admissionNudgeDate = claim.prevNudge;
    if (Object.keys(unstamp).length > 0) await ref.set(unstamp, { merge: true });
    return res.sent;
  };

  // The due-only query is the normal path. Should it ever fail (a Postgres
  // that rejects it), fall back to the full scan it replaced rather than skip
  // an hour of reminders: the gate below gives the same answer on both.
  let legacyScan = false;
  const loadPage = async (): Promise<ReminderRow[]> => {
    if (!legacyScan) {
      try {
        return await loadDueReminderPage({
          cursor,
          limit: PAGE_SIZE,
          anyHour: forceHour,
          defaultTz: DEFAULT_TZ,
          defaultHour: DEFAULT_HOUR,
        });
      } catch (e) {
        console.error("[telegram/daily] due query failed, full scan", e);
        legacyScan = true;
      }
    }
    let query = db
      .collection("profiles")
      .where("telegramRemindersEnabled", "==", true)
      .orderBy("__name__")
      .limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);
    const snap = await query.get();
    return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  };

  pages: while (true) {
    const rows = await loadPage();
    if (rows.length === 0) break;
    // Where the *next* page starts, once this page is fully sent. Held back
    // from `cursor` until then: `cursor` is the resume point handed to the
    // caller, and advancing it to the end of the page before sending meant a
    // budget break mid-page resumed *past* everyone still unsent — up to 199
    // readers silently losing that day's reminder, since nothing stamped them
    // either. `cursor` now only ever names someone already dealt with.
    const pageEnd = rows[rows.length - 1].id;

    // Gate to users who are due right now, before spending any send time.
    const due: { uid: string; localDate: string }[] = [];
    for (const doc of rows) {
      const p = doc.data;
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
      due.push({ uid: doc.id, localDate });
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
        batch.map(({ uid, localDate }) => sendOne(uid, localDate)),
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
    if (rows.length < PAGE_SIZE) break;
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      done = false;
      break;
    }
  }

  // Only after a finished sweep, so housekeeping never eats reminder time.
  // A second run in the same hour just finds nothing left to delete.
  let swept: Record<string, number> | undefined;
  if (done && new Date().getUTCHours() === SWEEP_UTC_HOUR) {
    try {
      swept = await sweepExpired({
        deadline: Math.min(Date.now() + SWEEP_BUDGET_MS, startedAt + TIME_BUDGET_MS),
      });
    } catch (e) {
      errors.push(`sweep: ${(e as Error)?.message ?? e}`);
    }
  }

  return NextResponse.json(
    done
      ? { ok: true, considered, sent, errors, done, ...(swept ? { swept } : {}) }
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
