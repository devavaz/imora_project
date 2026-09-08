/**
 * Seeds non-question Firestore content:
 *   - `flash_decks` and `flash_cards` (flash drills)
 *   - `practice_tests` (Practice Tests page cards)
 *
 * Run:
 *   npx tsx scripts/db/seed-content.ts
 *   npx tsx scripts/db/seed-content.ts --dry-run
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
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase admin env vars.");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

const dryRun = process.argv.includes("--dry-run");

/* ─── Flash decks + cards ────────────────────────────────────────────────── */
interface FlashDeck {
  id: string;
  label: string;
  description: string;
  color: "fuchsia" | "blue" | "emerald" | "amber";
  iconKey: "book" | "math" | "brain" | "bulb";
  order: number;
}

interface FlashCard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  order: number;
}

const DECKS: FlashDeck[] = [];

const ALL_CARDS: FlashCard[] = [];

/* ─── Practice tests ─────────────────────────────────────────────────────── */
interface PracticeTest {
  id: string;
  kind: "predicted" | "preppy";
  name: string;
  modules: number;
  duration: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topicFilter: string | null; // matches runner ?topic= param; null = mixed
  iconKey: "rocket" | "target" | "trophy" | "sparkle" | "star";
  palette: "blue" | "coral" | "amber" | "violet" | "emerald";
  description: string;
  order: number;
}

const TESTS: PracticeTest[] = [];

/* ─── Write helpers ──────────────────────────────────────────────────────── */
async function batchWrite(coll: string, docs: { id: string; data: FirebaseFirestore.DocumentData }[]) {
  if (dryRun) {
    console.log(`  [dry-run] would write ${docs.length} docs to ${coll}`);
    return;
  }
  const CHUNK = 400;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const slice = docs.slice(i, i + CHUNK);
    const batch = db.batch();
    for (const d of slice) batch.set(db.collection(coll).doc(d.id), d.data, { merge: true });
    await batch.commit();
  }
}

async function main() {
  console.log(`\n→ Seeding non-question content (${dryRun ? "DRY RUN" : "LIVE"})\n`);

  console.log(`flash_decks: ${DECKS.length}`);
  await batchWrite("flash_decks", DECKS.map((d) => ({ id: d.id, data: d })));

  console.log(`flash_cards: ${ALL_CARDS.length}`);
  await batchWrite("flash_cards", ALL_CARDS.map((c) => ({ id: c.id, data: c })));

  console.log(`practice_tests: ${TESTS.length}`);
  await batchWrite("practice_tests", TESTS.map((t) => ({ id: t.id, data: t })));

  console.log(`\n✓ Done.\n`);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
