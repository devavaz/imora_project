/**
 * End-to-end-ish test for the Telegram 6-digit login, no Telegram/browser needed.
 *
 * Run the dev server first (npm run dev on :3000), then:
 *   npx tsx scripts/test-login.ts
 *
 * It (1) seeds known codes straight into Firestore and hits the verify endpoint
 * for the happy path + every failure case, then (2) calls the bot webhook with a
 * fake Telegram update and verifies the code it generated. Reads creds from .env.
 */
import { loadEnvConfig } from "@next/env";
import * as admin from "firebase-admin";

/* ── load .env exactly like Next does (handles the multi-line PEM key) ── */
loadEnvConfig(process.cwd());

const BASE = "http://localhost:3000";
const SEC = process.env.TELEGRAM_WEBHOOK_SEC!;

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = admin.firestore();

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? `  — ${detail}` : ""}`);
  ok ? pass++ : fail++;
}

async function verify(code: string) {
  const r = await fetch(`${BASE}/api/auth/telegram/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function main() {
  // ── Part 1: seeded codes through the verify endpoint ──
  await db.collection("loginCodes").doc("424242").set({
    telegramId: "999000001", firstName: "Test", lastName: "Student",
    username: "tester", photoUrl: null, expiresAt: Date.now() + 120_000, consumed: false,
  });
  await db.collection("loginCodes").doc("111111").set({
    telegramId: "999000002", firstName: "Expired", lastName: null,
    username: null, photoUrl: null, expiresAt: Date.now() - 1000, consumed: false,
  });

  const valid = await verify("424242");
  check("valid code → customToken", valid.status === 200 && !!valid.body.customToken);

  const reused = await verify("424242");
  check("same code again → rejected (single-use)", reused.status === 401, reused.body.error);

  const expired = await verify("111111");
  check("expired code → rejected", expired.status === 401, expired.body.error);

  const unknown = await verify("999999");
  check("unknown code → rejected", unknown.status === 401, unknown.body.error);

  const malformed = await verify("12ab");
  check("malformed code → 400", malformed.status === 400, malformed.body.error);

  // ── Part 2: bot webhook generates a code, then we verify it ──
  const fakeUpdate = {
    message: { chat: { id: 555000111 }, from: { id: 555000111, first_name: "Webhook", username: "wh" }, text: "/login" },
  };
  const wh = await fetch(`${BASE}/api/bot/telegram`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": SEC },
    body: JSON.stringify(fakeUpdate),
  });
  check("webhook accepts /login", wh.status === 200);

  const noSecret = await fetch(`${BASE}/api/bot/telegram`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fakeUpdate),
  });
  check("webhook rejects missing secret → 403", noSecret.status === 403);

  // Read back the code the webhook minted for our fake user.
  const ptr = await db.collection("loginUsers").doc("555000111").get();
  const code = ptr.data()?.code as string | undefined;
  check("webhook wrote a 6-digit code to Firestore", !!code && /^\d{6}$/.test(code || ""), code || "none");

  if (code) {
    const loginWithMinted = await verify(code);
    check("minted code logs in → customToken", loginWithMinted.status === 200 && !!loginWithMinted.body.customToken);
  }

  // ── cleanup ──
  for (const id of ["424242", "111111"]) await db.collection("loginCodes").doc(id).delete();
  if (code) await db.collection("loginCodes").doc(code).delete();
  await db.collection("loginUsers").doc("555000111").delete();

  console.log(`\n${fail === 0 ? "🎉 all good" : "⚠️  some failed"}: ${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
