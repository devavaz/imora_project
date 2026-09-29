import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sameSecret } from "@/lib/same-secret";
import { bindTelegramChat, findUidByChat } from "@/lib/telegram/link";
import { sendTodaysPlan } from "@/lib/telegram/daily";
import { sendAdmissionPlan } from "@/lib/telegram/admission";
import {
  handleAdminProCommand,
  isAdminProCommand,
  isTelegramAdmin,
} from "@/lib/telegram/admin-pro";
import {
  approveLoginSession,
  denyLoginSession,
  isValidNonce,
  peekLoginSession,
} from "@/lib/telegram/login-session";

/**
 * Telegram bot webhook. Telegram POSTs every update (messages, button taps)
 * here. We care about:
 *   - `/start`            → welcome + a "get code" button
 *   - `/start auth_<n>`   → one-tap sign-in: ask the user to confirm a browser
 *   - `/login`            → mint a 6-digit code and send it
 *   - `/today`            → the day's study plan on demand
 *   - `/admission`        → the outstanding steps of the admission plan
 *   - the "Renew" button  → mint a fresh code in place
 *   - admin Pro cmds      → /pro /revokepro /whois (TELEGRAM_ADMIN_CHAT_IDS)
 *
 * The code is written to `loginCodes/{code}`; the website's
 * /api/auth/telegram/code endpoint reads + burns it to log the user in.
 *
 * Setup (run once): point Telegram at this route, with a shared secret so
 * randoms can't POST fake updates:
 *   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://beta.imora.uz/api/bot/telegram&secret_token=<TELEGRAM_WEBHOOK_SEC>
 *
 * Use **the host that actually has a deployment**, and never a host that
 * redirects: Telegram does not follow redirects, so a webhook on a 308ing host
 * never delivers an update. Today that host is `beta.imora.uz`; this said
 * `www.imora.uz`, which by then answered every request with Vercel's
 * DEPLOYMENT_NOT_FOUND, and getWebhookInfo had been reporting
 * `"Wrong response from the webhook: 404 Not Found"` — every bot command and
 * the whole Telegram sign-in flow was dead, silently, on a working codebase.
 *
 * So verify after every domain move, not just after editing this file:
 * getWebhookInfo's `url` must name the live host and `last_error_message`
 * must be absent. A stale local tunnel here (trycloudflare.com etc.) breaks
 * login for everyone the same way — re-run setWebhook when done debugging.
 */

const CODE_TTL_MS = 2 * 60_000; // a code is good for 2 minutes
const BOT_API = (method: string) =>
  `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

const RENEW_KEYBOARD = {
  inline_keyboard: [[{ text: "🔄 Yangilash / Renew", callback_data: "login_renew" }]],
};

type TgUser = { id: number; first_name: string; last_name?: string; username?: string };

async function callTelegram(method: string, body: Record<string, unknown>) {
  await fetch(BOT_API(method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Telegram re-delivers an update it got no answer to; a hung reply call
    // must not hold this one past that.
    signal: AbortSignal.timeout(10_000),
  });
}

/**
 * Returns the user's current valid code, or mints a new one.
 * "Reused" mirrors 42Bot's "your old code still works, use it or wait" message.
 * We track the active code in `loginUsers/{id}` so the reuse check is a single
 * direct read (no Firestore composite index needed).
 */
async function getOrCreateCode(from: TgUser): Promise<{ code: string; reused: boolean }> {
  const userRef = db.collection("loginUsers").doc(String(from.id));
  const userSnap = await userRef.get();
  const active = userSnap.data();

  if (active?.code && typeof active.expiresAt === "number" && Date.now() < active.expiresAt) {
    const codeSnap = await db.collection("loginCodes").doc(active.code).get();
    if (codeSnap.exists && codeSnap.data()?.consumed === false) {
      return { code: active.code, reused: true };
    }
  }

  // Mint a fresh, collision-free 6-digit code (CSPRNG — not Math.random).
  let code = "";
  for (let i = 0; i < 5; i++) {
    code = String(randomInt(100000, 1000000)); // inclusive 100000 … exclusive 1000000
    const snap = await db.collection("loginCodes").doc(code).get();
    const d = snap.data();
    if (!snap.exists || d?.consumed || (typeof d?.expiresAt === "number" && Date.now() > d.expiresAt)) break;
  }

  const expiresAt = Date.now() + CODE_TTL_MS;
  const ttlAt = new Date(expiresAt).toISOString();
  await db.collection("loginCodes").doc(code).set({
    telegramId: String(from.id),
    firstName: from.first_name,
    lastName: from.last_name ?? null,
    username: from.username ?? null,
    photoUrl: null,
    expiresAt,
    ttlAt,
    consumed: false,
  });
  await userRef.set({ code, expiresAt, ttlAt });

  return { code, reused: false };
}

/**
 * Consume a reminder-link token (minted by /api/telegram/reminders) and bind
 * this chat to the account that requested it. Single-use, via transaction, so a
 * leaked deep link can't be replayed. Returns true on a successful bind.
 */
async function consumeLinkToken(token: string, from: TgUser): Promise<boolean> {
  const ref = db.collection("telegramLinks").doc(token);
  let bound: { uid: string; timezone?: string } | null = null;
  try {
    bound = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const d = snap.data() as Record<string, unknown>;
      if (d.consumed) return null;
      if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) return null;
      tx.update(ref, { consumed: true, consumedAt: Date.now() });
      return { uid: String(d.uid), timezone: d.timezone ? String(d.timezone) : undefined };
    });
  } catch {
    return false;
  }
  if (!bound) return false;
  await bindTelegramChat(bound.uid, from.id, { username: from.username ?? null, timezone: bound.timezone });
  return true;
}

const LINKED_OK =
  "✅ Bog'landi! Endi har kuni ertalab kunlik rejangizni shu yerda yuboraman.\n\n" +
  "Linked! I'll send your daily study plan here each morning. Send /today to see today's, /admission for your admission checklist, or /stop to pause.";

const WELCOME =
  "👋 *Imora*ga xush kelibsiz!\n\n" +
  "Saytga kirish uchun pastdagi tugmani bosing yoki /login yuboring — sizga 6 xonali kod beraman.\n\n" +
  "Welcome to *Imora*! Tap the button below or send /login to get a 6-digit code to sign in on the website.";

/**
 * One-tap sign-in confirmation. The prompt names the browser and city because
 * this button is the *only* thing standing between a forwarded deep link and a
 * stranger's browser being signed in as this user — see
 * `lib/telegram/login-session.ts`. Never approve on the `/start` alone.
 */
function confirmSignInMessage(meta: { device: string; location: string }): string {
  const where = meta.location ? `${meta.device} · ${meta.location}` : meta.device;
  return (
    "🔐 *Imora* saytiga kirmoqchimisiz?\n\n" +
    `\`${where}\`\n\n` +
    "Agar bu siz bo'lmasangiz, tugmani bosmang.\n\n" +
    "Sign in to *Imora* on this device? If this wasn't you, don't tap."
  );
}

const CONFIRM_KEYBOARD = (nonce: string) => ({
  inline_keyboard: [
    [{ text: "✅ Ha, bu men / Yes, it's me", callback_data: `auth_ok:${nonce}` }],
    [{ text: "❌ Men emas / Not me", callback_data: `auth_no:${nonce}` }],
  ],
});

const AUTH_LINK_STALE =
  "⚠️ Bu kirish so'rovi muddati tugagan. Saytda tugmani qaytadan bosing.\n\n" +
  "That sign-in request expired. Tap the button on the website again.";

const GET_CODE_KEYBOARD = {
  inline_keyboard: [[{ text: "🔑 Kod olish / Get code", callback_data: "login_renew" }]],
};

function codeMessage({ code, reused }: { code: string; reused: boolean }): string {
  if (reused) {
    return (
      "♻️ Eski kodingiz hali ham amal qiladi — uni ishlating yoki 1 daqiqat kuting.\n\n" +
      "Your previous code is still valid — use it or wait a minute."
    );
  }
  return (
    "🔑 Kirish kodingiz / Your login code:\n\n" +
    `\`${code}\`\n\n` +
    "⏱ 2 daqiqa amal qiladi. Imora saytida kiriting.\n" +
    "Valid for 2 minutes. Enter it on the Imora website."
  );
}

export async function POST(request: Request) {
  // Reject anything that isn't Telegram talking to us.
  const expected = process.env.TELEGRAM_WEBHOOK_SEC;
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!expected || !secret || !sameSecret(secret, expected)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const update = await request.json();

    // ── One-tap sign-in: Confirm / Not me ──
    const authCb = /^auth_(ok|no):([0-9a-f]{32})$/.exec(update.callback_query?.data ?? "");
    if (authCb) {
      const q = update.callback_query;
      const [, verdict, nonce] = authCb;
      let text: string;
      if (verdict === "no") {
        await denyLoginSession(nonce);
        text =
          "🚫 Bekor qilindi. Hech kim kirmadi.\n\nCancelled — nobody was signed in.";
      } else {
        const result = await approveLoginSession(nonce, q.from);
        text =
          result === "ok"
            ? "✅ Tayyor! Brauzeringizga qayting — avtomatik kirasiz.\n\nDone! Return to your browser, you're being signed in."
            : AUTH_LINK_STALE;
      }
      await callTelegram("editMessageText", {
        chat_id: q.message.chat.id,
        message_id: q.message.message_id,
        text,
        reply_markup: { inline_keyboard: [] },
      });
      await callTelegram("answerCallbackQuery", { callback_query_id: q.id });
      return NextResponse.json({ ok: true });
    }

    // ── A button tap (the Renew button) ──
    if (update.callback_query?.data === "login_renew") {
      const q = update.callback_query;
      const result = await getOrCreateCode(q.from);
      await callTelegram("editMessageText", {
        chat_id: q.message.chat.id,
        message_id: q.message.message_id,
        text: codeMessage(result),
        parse_mode: "Markdown",
        reply_markup: result.reused ? undefined : RENEW_KEYBOARD,
      });
      await callTelegram("answerCallbackQuery", { callback_query_id: q.id });
      return NextResponse.json({ ok: true });
    }

    const msg = update.message;

    // ── /start — welcome, /start login → mint code, /start link_<token> → bind ──
    // Deep links can only pass a payload to /start (not arbitrary commands), so
    // the site uses t.me/<bot>?start=login for the auth button.
    if (msg?.text && /^\/start\b/.test(msg.text.trim())) {
      const param = msg.text.trim().split(/\s+/)[1] ?? "";
      if (param.startsWith("link_")) {
        const ok = await consumeLinkToken(param.slice("link_".length), msg.from);
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: ok
            ? LINKED_OK
            : "⚠️ Bu havola muddati tugagan yoki ishlatilgan. Saytdan qaytadan urinib ko'ring.\n\nThat link expired or was already used. Please try again from the website.",
        });
        return NextResponse.json({ ok: true });
      }
      // Site one-tap button: t.me/imorauzbot?start=auth_<nonce>. The tap only
      // *asks*; the inline button below is what actually approves.
      if (param.startsWith("auth_")) {
        const nonce = param.slice("auth_".length);
        const meta = isValidNonce(nonce) ? await peekLoginSession(nonce) : null;
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: meta ? confirmSignInMessage(meta) : AUTH_LINK_STALE,
          parse_mode: meta ? "Markdown" : undefined,
          reply_markup: meta ? CONFIRM_KEYBOARD(nonce) : undefined,
        });
        return NextResponse.json({ ok: true });
      }
      // Site "Open bot" button: t.me/imorauzbot?start=login
      if (param === "login" || param === "code") {
        const result = await getOrCreateCode(msg.from);
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: codeMessage(result),
          parse_mode: "Markdown",
          reply_markup: result.reused ? undefined : RENEW_KEYBOARD,
        });
        return NextResponse.json({ ok: true });
      }
      await callTelegram("sendMessage", {
        chat_id: msg.chat.id,
        text: WELCOME,
        parse_mode: "Markdown",
        reply_markup: GET_CODE_KEYBOARD,
      });
      return NextResponse.json({ ok: true });
    }

    // ── /today — send the plan for today on demand ──
    if (msg?.text && /^\/today\b/.test(msg.text.trim())) {
      const uid = await findUidByChat(msg.chat.id);
      if (!uid) {
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: "You're not linked yet. Open Imora → Profile → Link Telegram to get daily reminders.",
        });
      } else {
        await sendTodaysPlan(uid, { force: true });
      }
      return NextResponse.json({ ok: true });
    }

    // ── /admission — the outstanding steps of the package in progress ──
    // Uzbek reply, unlike the rest of this bot: every line of it is lesson text
    // from the admission library, which is written in Uzbek. See
    // `lib/telegram/admission`.
    if (msg?.text && /^\/admission\b/.test(msg.text.trim())) {
      const uid = await findUidByChat(msg.chat.id);
      if (!uid) {
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: "You're not linked yet. Open Imora → Profile → Link Telegram first.",
        });
      } else {
        const res = await sendAdmissionPlan(uid);
        if (!res.sent) {
          await callTelegram("sendMessage", {
            chat_id: msg.chat.id,
            text:
              res.reason === "nothing-open"
                ? "Belgilanmagan qadam yo\u2019q. Yangi paketni oching: imora.uz/admission"
                : "Hozir yuborib bo\u2019lmadi \u2014 birozdan keyin urinib ko\u2019ring.",
          });
        }
      }
      return NextResponse.json({ ok: true });
    }

    // ── /stop — pause reminders (keeps the link so /today still works) ──
    if (msg?.text && /^\/stop\b/.test(msg.text.trim())) {
      const uid = await findUidByChat(msg.chat.id);
      if (uid) {
        await db.collection("profiles").doc(uid).set(
          { telegramRemindersEnabled: false },
          { merge: true },
        );
      }
      await callTelegram("sendMessage", {
        chat_id: msg.chat.id,
        text: "🔕 Daily reminders paused. Send /today anytime, or re-enable them in the app.",
      });
      return NextResponse.json({ ok: true });
    }

    // ── A /login message ──
    if (msg?.text && /^\/login\b/.test(msg.text.trim())) {
      const result = await getOrCreateCode(msg.from);
      await callTelegram("sendMessage", {
        chat_id: msg.chat.id,
        text: codeMessage(result),
        parse_mode: "Markdown",
        reply_markup: result.reused ? undefined : RENEW_KEYBOARD,
      });
      return NextResponse.json({ ok: true });
    }

    // ── Admin Pro commands (/pro, /revokepro, /whois, /adminhelp) ──
    if (msg?.text && isAdminProCommand(msg.text)) {
      const fromId = msg.from?.id;
      if (!fromId || !isTelegramAdmin(fromId)) {
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: "⛔ Admin only.",
        });
        return NextResponse.json({ ok: true });
      }
      try {
        const reply = await handleAdminProCommand(msg.text);
        if (reply) {
          await callTelegram("sendMessage", {
            chat_id: msg.chat.id,
            text: reply,
            parse_mode: "Markdown",
          });
        }
      } catch (err) {
        console.error("[telegram admin] command failed", err);
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: `❌ Failed: ${err instanceof Error ? err.message : "unknown error"}`,
        });
      }
      return NextResponse.json({ ok: true });
    }

    // Anything else: acknowledge so Telegram stops retrying.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    // Still return 200 — a 500 makes Telegram retry the same update forever.
    return NextResponse.json({ ok: true });
  }
}
