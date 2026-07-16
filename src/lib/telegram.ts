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
