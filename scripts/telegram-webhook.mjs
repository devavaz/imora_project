#!/usr/bin/env node
// Manage the @get9uzbot Telegram webhook. Reads TELEGRAM_BOT_TOKEN and
// TELEGRAM_WEBHOOK_SEC from .env (or the process env).
//
//   node scripts/telegram-webhook.mjs info            # who am I + current webhook + last error
//   node scripts/telegram-webhook.mjs set [url]       # register (default: prod www host)
//   node scripts/telegram-webhook.mjs delete          # unregister
//
// Telegram does NOT follow redirects, so the URL must be the canonical host
// that serves /api/bot/telegram directly (https://www.get9.uz/..., not the
// apex get9.uz which 307s to www). For local testing, pass your live tunnel
// URL: node scripts/telegram-webhook.mjs set https://<tunnel>/api/bot/telegram
import { readFileSync } from "node:fs";

function fromEnv(key) {
  if (process.env[key]) return process.env[key].trim();
  try {
    const txt = readFileSync(new URL("../.env", import.meta.url), "utf8");
    const m = txt.match(new RegExp(`^${key}=(.*)$`, "m"));
    return m ? m[1].trim() : "";
  } catch {
    return "";
  }
}

const TOKEN = fromEnv("TELEGRAM_BOT_TOKEN");
const SEC = fromEnv("TELEGRAM_WEBHOOK_SEC");
const DEFAULT_URL = "https://www.get9.uz/api/bot/telegram";

if (!TOKEN) {
  console.error("✗ Missing TELEGRAM_BOT_TOKEN (.env or env)");
  process.exit(1);
}

const api = (method, params) => {
  const url = new URL(`https://api.telegram.org/bot${TOKEN}/${method}`);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return fetch(url).then((r) => r.json());
};

const cmd = process.argv[2] ?? "info";

if (cmd === "info") {
  const me = await api("getMe");
  const info = await api("getWebhookInfo");
  console.log("bot:", me.result?.username ? `@${me.result.username}` : JSON.stringify(me));
  console.log(JSON.stringify(info.result ?? info, null, 2));
} else if (cmd === "set") {
  if (!SEC) {
    console.error("✗ Missing TELEGRAM_WEBHOOK_SEC (.env or env)");
    process.exit(1);
  }
  const url = process.argv[3] ?? DEFAULT_URL;
  if (/^https:\/\/get9\.uz/i.test(url)) {
    console.warn("⚠️  get9.uz redirects to www — use https://www.get9.uz/... (Telegram won't follow redirects)");
  }
  const res = await api("setWebhook", {
    url,
    secret_token: SEC,
    allowed_updates: JSON.stringify(["message", "callback_query"]),
    drop_pending_updates: "true",
  });
  console.log(res.ok ? `✓ webhook set → ${url}` : "✗ failed");
  console.log(JSON.stringify(res, null, 2));
} else if (cmd === "delete") {
  const res = await api("deleteWebhook", { drop_pending_updates: "true" });
  console.log(JSON.stringify(res, null, 2));
} else {
  console.log("usage: node scripts/telegram-webhook.mjs [info | set [url] | delete]");
}
