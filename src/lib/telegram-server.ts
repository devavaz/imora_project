// Server-only Telegram helpers. Never import this from a client component —
// it reads TELEGRAM_BOT_TOKEN. The public username/URL live in ./telegram.ts.

const BOT_API = (method: string) =>
  `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

/**
 * Send a plain-text message via @get9uzbot. No-ops (returns false) when the
 * token is unset, and never throws — callers shouldn't fail if Telegram does.
 * Plain text (no parse_mode) so arbitrary user content can't break formatting.
 */
export async function sendTelegramMessage(
  chatId: string | number,
  text: string,
): Promise<boolean> {
  if (!process.env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    const res = await fetch(BOT_API("sendMessage"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4096), // Telegram hard limit
        disable_web_page_preview: true,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error("[telegram] sendMessage failed:", err);
    return false;
  }
}
