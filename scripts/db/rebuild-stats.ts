/**
 * One-shot: recompute practice_stats/global from current Firestore state.
 * Run this once after seeding, or any time the bank changes outside the seeder.
 *
 *   npx tsx scripts/db/rebuild-stats.ts
 */

import { readFileSync } from "fs";
import { resolve } from "path";

function loadEnv() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv();

import * as admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
      privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    }),
  });
}
const db = admin.firestore();

async function main() {
  console.log("→ Rebuilding practice_stats/global …");
  const snap = await db.collection("practice_questions").select("topic", "subTopic").get();
  const byTopic: Record<string, number> = { "English Reading": 0, Writing: 0, Math: 0 };
  const bySubTopic: Record<string, number> = {};
  for (const d of snap.docs) {
    const data = d.data() as { topic?: string; subTopic?: string };
    if (data.topic) byTopic[data.topic] = (byTopic[data.topic] ?? 0) + 1;
    if (data.subTopic) bySubTopic[data.subTopic] = (bySubTopic[data.subTopic] ?? 0) + 1;
  }
  const passageSnap = await db.collection("practice_passages").select().get();
  await db.collection("practice_stats").doc("global").set({
    totalCount: snap.size,
    byTopic,
    bySubTopic,
    passageCount: passageSnap.size,
    updatedAt: Date.now(),
  });
  console.log(`✓ ${snap.size} questions, ${passageSnap.size} passages, ${Object.keys(bySubTopic).length} subtopics`);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
