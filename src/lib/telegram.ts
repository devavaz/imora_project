// The single Telegram bot for the whole app. It serves two purposes:
//   • Authentication — mints 6-digit login codes (see /api/bot/telegram).
//   • Feedback — a direct contact channel from the feedback widget.
// Keep the username/URL here so the auth flow and the feedback widget never
// drift apart.
export const TELEGRAM_BOT_USERNAME = "get9uzbot";
export const TELEGRAM_BOT_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}`;
/** Opens the bot and auto-sends `/start login` so the webhook mints a code. */
export const TELEGRAM_LOGIN_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}?start=login`;

// Human support chat (billing receipts, account help). Not the bot.
export const TELEGRAM_SUPPORT_USERNAME = "askget9";
export const TELEGRAM_SUPPORT_HANDLE = `@${TELEGRAM_SUPPORT_USERNAME}`;
export const TELEGRAM_SUPPORT_URL = `https://t.me/${TELEGRAM_SUPPORT_USERNAME}`;

/**
 * Open a Telegram chat with optional pre-filled text (like mailto:?body=).
 * Works on Telegram mobile apps and most Telegram Desktop/Web builds:
 *   https://t.me/<user>?text=<urlencoded message>
 */
export function telegramChatUrl(
  username: string = TELEGRAM_SUPPORT_USERNAME,
  text?: string,
): string {
  const user = username.replace(/^@/, "");
  const base = `https://t.me/${user}`;
  if (!text?.trim()) return base;
  return `${base}?text=${encodeURIComponent(text.trim())}`;
}

/** Prefill for Pro payment receipt messages after UzCard transfer. */
export function proPaymentTelegramMessage(opts: {
  planTitle: string;
  amount: string;
  /** Firebase / Google email when known (Telegram-only accounts may not have one). */
  email?: string | null;
}): string {
  const emailLine =
    opts.email && opts.email.includes("@")
      ? `Email: ${opts.email.trim()}\n`
      : "";
  return (
    `Assalomu alaykum! Get9 Pro to'lov qildim.\n\n` +
    `Plan: ${opts.planTitle}\n` +
    `Summa: ${opts.amount}\n` +
    emailLine +
    `\nChekni (screenshot) shu yerga yuboraman — Pro aktivatsiya uchun.`
  );
}
