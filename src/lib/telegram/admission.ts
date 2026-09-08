// Sends the admission nudge. The wording, the cadence rule and the "which
// package" choice live in `./admission-format`, which is pure; this half is the
// database read and the Bot API call. Used by:
//   • the daily cron   (/api/telegram/daily)           — every few days
//   • the bot webhook  (/api/bot/telegram, /admission) — on demand
//
// Note that reaching the item text means importing the 4.2MB admission library
// on every route that sends one. That is the price of a notification a reader
// can act on without opening the app, and it is paid on the server only.

import { db } from "@/lib/db";
import { sendTelegramMessage } from "@/lib/telegram-server";
import { PLAN_COLLECTION, PLAN_DOC, readPlanItems } from "@/lib/admission/plan-server";
import { focusPackage, formatAdmissionPlanMessage } from "./admission-format";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/$/, "");

export interface AdmissionSendResult {
  sent: boolean;
  reason?: "not-linked" | "nothing-open" | "send-failed";
}

/**
 * Send one reader their outstanding admission steps.
 *
 * `profile` is accepted so the daily sweep — which is already paging through
 * profile documents — does not pay a second read per user.
 */
export async function sendAdmissionPlan(
  uid: string,
  { profile: known }: { profile?: Record<string, unknown> } = {},
): Promise<AdmissionSendResult> {
  const [profileSnap, planSnap] = await Promise.all([
    known ? null : db.collection("profiles").doc(uid).get(),
    db.collection("profiles").doc(uid).collection(PLAN_COLLECTION).doc(PLAN_DOC).get(),
  ]);

  const profile = (known ?? profileSnap?.data() ?? {}) as Record<string, unknown>;
  const chatId = profile.telegramChatId as string | number | undefined;
  if (!chatId) return { sent: false, reason: "not-linked" };

  const data = planSnap.data();
  const items = readPlanItems(data);
  const packages = (data?.packages ?? {}) as Record<string, { done: number; total: number }>;
  const slug = focusPackage(
    packages,
    typeof profile.admissionFocusPackage === "string" ? profile.admissionFocusPackage : null,
  );
  if (!slug) return { sent: false, reason: "nothing-open" };

  const msg = await formatAdmissionPlanMessage(slug, items, {
    name: (profile.displayName as string) || null,
  });
  if (!msg) return { sent: false, reason: "nothing-open" };

  const ok = await sendTelegramMessage(chatId, msg, {
    parseMode: "HTML",
    // Steps are ticked inside the lessons, so the button opens the package the
    // message is about rather than a plan page (which no longer exists).
    keyboard: [[{ text: "✅ Qadamlar", url: `${APP_URL}/admission/packages/${slug}` }]],
  });
  return { sent: ok, reason: ok ? undefined : "send-failed" };
}
