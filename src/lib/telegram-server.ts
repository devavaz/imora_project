// Server-only Telegram helpers. Never import this from a client component —
// it reads TELEGRAM_BOT_TOKEN. The public username/URL live in ./telegram.ts.

const BOT_API = (method: string) =>
  `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

/** Inline-keyboard button (subset we use). */
export interface InlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface SendMessageOptions {
  /** "HTML" | "Markdown" — omit for plain text (safest for user content). */
  parseMode?: "HTML" | "Markdown";
  /** Inline keyboard rows. */
  keyboard?: InlineButton[][];
  /** Defaults to true — reminders shouldn't spawn link cards. */
  disablePreview?: boolean;
}

/**
 * Send a message via @imorauzbot. No-ops (returns false) when the token is unset,
 * and never throws — callers shouldn't fail if Telegram does.
 *
 * Defaults to plain text (no parse_mode) so arbitrary user content can't break
 * formatting. Pass `parseMode: "HTML"` only with app-generated, escaped content.
 */
export async function sendTelegramMessage(
  chatId: string | number,
  text: string,
  opts: SendMessageOptions = {},
): Promise<boolean> {
  if (!process.env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    const body: Record<string, unknown> = {
      chat_id: chatId,
      text: text.slice(0, 4096), // Telegram hard limit
      disable_web_page_preview: opts.disablePreview ?? true,
    };
    if (opts.parseMode) body.parse_mode = opts.parseMode;
    if (opts.keyboard) body.reply_markup = { inline_keyboard: opts.keyboard };

    const res = await fetch(BOT_API("sendMessage"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // A hung call would hold a whole cron batch past the sweep's time budget.
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch (err) {
    console.error("[telegram] sendMessage failed:", err);
    return false;
  }
}

/**
 * Users who signed in through the Telegram bot get `uid = telegram:<id>`, so
 * their chat id is the numeric suffix — no linking handshake required. Returns
 * the chat id string, or null for Google/email accounts.
 */
export function deriveTelegramChatId(uid: string): string | null {
  const m = /^telegram:(\d+)$/.exec(uid);
  return m ? m[1] : null;
}
