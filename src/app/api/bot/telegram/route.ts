import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sameSecret } from "@/lib/same-secret";
import {
  bindTelegramChat,
  findConfirmedUidByChat,
  findUidByChat,
  unlinkChat,
} from "@/lib/telegram/link";
import {
  confirmLinkToken,
  declineLinkToken,
  describeLinkAccount,
  isValidLinkToken,
  openLinkToken,
} from "@/lib/telegram/link-token";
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
 *   - `/start link_<t>`   → reminder link: ask the user to confirm the account
 *   - `/start auth_<n>`   → one-tap sign-in: ask the user to confirm a browser
 *   - `/login`            → mint a 6-digit code and send it
 *   - `/today`            → the day's study plan on demand
 *   - `/admission`        → the outstanding steps of the admission plan
 *   - `/stop`             → pause reminders, keep the link
 *   - `/unlink`           → detach this chat from whatever account it is linked to
 *   - the "Renew" button  → mint a fresh code in place
 *   - admin Pro cmds      → /pro /revokepro /whois (TELEGRAM_ADMIN_CHAT_IDS)
 *
 * The code is written to `loginCodes/{code}`; the website's
 * /api/auth/telegram/code endpoint reads + burns it to log the user in.
 *
 * Setup (run once): point Telegram at this route, with a shared secret so
 * randoms can't POST fake updates:
 *   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<NEXT_PUBLIC_APP_URL host>/api/bot/telegram&secret_token=<TELEGRAM_WEBHOOK_SEC>
 *
 * Use **the host that actually has a deployment**, and never a host that
 * redirects: Telegram does not follow redirects, so a webhook on a 308ing host
 * never delivers an update. That host is whatever `NEXT_PUBLIC_APP_URL` names (`b.get9.uz` while
 * imora.uz is still the placeholder); this said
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
 * The prompt a reminder link opens. It names the account because that line is
 * the only thing between a link somebody else sent and this Telegram opening
 * *their* account in the Mini App — see `lib/telegram/link-token.ts`. Sent as
 * plain text, never Markdown: the name is whatever its owner typed.
 */
function confirmLinkMessage(account: string | null, replacing: boolean): string {
  const uz = account ? `Hisob: ${account}` : "Hisob: saytda ochilgan Imora hisobi";
  const en = account ? `Account: ${account}` : "Account: an Imora account created on the website";
  return (
    "🔗 Bu Telegramni shu Imora hisobiga ulaysizmi?\n\n" +
    `${uz}\n\n` +
    "Tasdiqlasangiz, kunlik reja shu yerga keladi va shu Telegramdagi Imora ilovasi aynan shu hisobni ochadi. " +
    "Bu hisob sizniki bo'lmasa, tasdiqlamang.\n" +
    (replacing ? "⚠️ Bu Telegram hozir boshqa hisobga ulangan — tasdiqlasangiz, o'sha ulanish almashtiriladi.\n" : "") +
    "\n" +
    "Connect this Telegram to this Imora account?\n\n" +
    `${en}\n\n` +
    "If you confirm, your daily plan arrives here and the Imora app inside this Telegram opens that account. " +
    "If this account isn't yours, don't confirm." +
    (replacing ? "\n⚠️ This Telegram is connected to a different account now — confirming replaces that." : "")
  );
}

const CONFIRM_LINK_KEYBOARD = (token: string) => ({
  inline_keyboard: [
    [{ text: "✅ Ha, ulash / Yes, connect", callback_data: `link_ok:${token}` }],
    [{ text: "❌ Yo'q / No", callback_data: `link_no:${token}` }],
  ],
});

const LINK_STALE =
  "⚠️ Bu havola muddati tugagan yoki ishlatilgan. Saytdan qaytadan urinib ko'ring.\n\n" +
  "That link expired or was already used. Please try again from the website.";

const UNLINKED =
  "🔓 Uzildi. Kunlik eslatmalar endi kelmaydi, va shu Telegramdagi Imora ilovasi Telegram hisobingizni ochadi. " +
  "Qayta ulash uchun: Imora → Profile → Link Telegram.\n\n" +
  "Unlinked. Daily reminders stop, and the Imora app in this Telegram will open your Telegram account. " +
  "To link again: Imora → Profile → Link Telegram.";

const NOTHING_LINKED =
  "ℹ️ Bu Telegram hech qaysi Imora hisobiga ulanmagan.\n\n" +
  "This Telegram isn't linked to any Imora account.";

const LINK_DECLINED =
  "🚫 Bekor qilindi. Hech narsa ulanmadi.\n\nCancelled — nothing was connected.";

const LINKED_OK =
  "✅ Bog'landi! Endi har kuni ertalab kunlik rejangizni shu yerda yuboraman.\n" +
  "Oxirgi qadam: saytga qaytib, Profile → Telegram bo'limida Approve tugmasini bosing — shunda Telegramdagi Imora ilovasi hisobingizni ochadi.\n\n" +
  "Linked! I'll send your daily study plan here each morning. One last step: back on the website, press Approve in Profile → Telegram so the Imora app inside Telegram can open your account. " +
  "Send /today to see today's plan, /stop to pause, or /unlink to disconnect.";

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

    // ── Reminder link: Connect / No ──
    const linkCb = /^link_(ok|no):([0-9a-f]{32})$/.exec(update.callback_query?.data ?? "");
    if (linkCb) {
      const q = update.callback_query;
      const [, verdict, token] = linkCb;
      const chatId = q.message?.chat?.id;
      // The presser must be the person the prompt was sent to, in their own
      // chat with the bot. `confirmLinkToken` checks the first half against
      // the token; this is the second, and it is what makes the chat id below
      // the presser's own.
      const own = typeof q.from?.id === "number" && chatId === q.from.id;
      let text = LINK_STALE;
      if (own && verdict === "no") {
        await declineLinkToken(token, q.from.id);
        text = LINK_DECLINED;
      } else if (own) {
        const bound = await confirmLinkToken(token, q.from.id);
        if (bound) {
          // `pending`, never `confirmed`: this press proves who owns the
          // Telegram, not who owns the account — a leaked link URL puts a
          // stranger on this button. Reminders start now; the Mini App
          // sign-in waits for the owner's Approve on the web
          // (`approvePendingLink`), which is the half only a session can give.
          await bindTelegramChat(bound.uid, q.from.id, {
            username: q.from.username ?? null,
            timezone: bound.timezone,
            pending: {
              username: q.from.username ?? null,
              name:
                [q.from.first_name, q.from.last_name]
                  .filter(Boolean)
                  .join(" ")
                  .trim() || null,
            },
          });
          text = LINKED_OK;
        }
      }
      if (chatId != null && q.message?.message_id != null) {
        await callTelegram("editMessageText", {
          chat_id: chatId,
          message_id: q.message.message_id,
          text,
          reply_markup: { inline_keyboard: [] },
        });
      }
      await callTelegram("answerCallbackQuery", { callback_query_id: q.id });
      return NextResponse.json({ ok: true });
    }

    // ── A button tap (the Renew button) ──
    // Private chats only, like every path that mints a code: in a group the
    // code would be posted where any member can read and use it.
    if (update.callback_query?.data === "login_renew") {
      const q = update.callback_query;
      if (typeof q.from?.id !== "number" || q.message?.chat?.id !== q.from.id) {
        await callTelegram("answerCallbackQuery", { callback_query_id: q.id });
        return NextResponse.json({ ok: true });
      }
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
      // Profile "Link Telegram" button: t.me/imorauzbot?start=link_<token>.
      // Like the sign-in below, the tap only *asks* — the bind is the button.
      if (param.startsWith("link_")) {
        const token = param.slice("link_".length);
        const fromId = msg.from?.id;
        // Private chat only: there the chat id is the sender's own id, which
        // is what gets bound.
        const asked =
          isValidLinkToken(token) && typeof fromId === "number" && msg.chat.id === fromId
            ? await openLinkToken(token, fromId)
            : null;
        if (!asked) {
          await callTelegram("sendMessage", { chat_id: msg.chat.id, text: LINK_STALE });
          return NextResponse.json({ ok: true });
        }
        const [account, current] = await Promise.all([
          describeLinkAccount(asked.uid),
          findConfirmedUidByChat(fromId),
        ]);
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: confirmLinkMessage(account, current !== null && current !== asked.uid),
          reply_markup: CONFIRM_LINK_KEYBOARD(token),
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
      // Private chat only — a code posted in a group signs in whoever reads it.
      if (param === "login" || param === "code") {
        if (typeof msg.from?.id !== "number" || msg.chat.id !== msg.from.id) {
          return NextResponse.json({ ok: true });
        }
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

    // ── /unlink — detach this chat from whatever account it is linked to ──
    // No account lookup and no session: owning the chat is the authority to
    // take it off an account, including one the sender cannot sign in to —
    // see `unlinkChat`. Private chats only, where the chat is the sender's
    // own; in a group it is ignored, since anyone there could send it.
    if (msg?.text && /^\/unlink\b/.test(msg.text.trim())) {
      if (typeof msg.from?.id === "number" && msg.chat.id === msg.from.id) {
        const unlinked = await unlinkChat(msg.from.id);
        await callTelegram("sendMessage", {
          chat_id: msg.chat.id,
          text: unlinked ? UNLINKED : NOTHING_LINKED,
        });
      }
      return NextResponse.json({ ok: true });
    }

    // ── A /login message ──
    // Private chat only — same reason as /start login above.
    if (msg?.text && /^\/login\b/.test(msg.text.trim())) {
      if (typeof msg.from?.id !== "number" || msg.chat.id !== msg.from.id) {
        return NextResponse.json({ ok: true });
      }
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
