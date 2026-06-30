// The single Telegram bot for the whole app. It serves two purposes:
//   • Authentication — mints 6-digit login codes (see /api/bot/telegram).
//   • Feedback — a direct contact channel from the feedback widget.
// Keep the username/URL here so the auth flow and the feedback widget never
// drift apart.
export const TELEGRAM_BOT_USERNAME = "get9uzbot";
export const TELEGRAM_BOT_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}`;
