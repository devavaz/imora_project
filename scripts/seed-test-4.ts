/**
 * Seed Practice Test 4 questions from extracted JSON files to Firestore.
 *
 * Usage:
 *   npx tsx scripts/seed-test-4.ts
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import * as admin from "firebase-admin";

/* ─── Fixed .env Parser ─────────────────────────────────────────────────── */
function loadEnv() {
  const envFiles = [".env.local", ".env"];
  for (const file of envFiles) {
    try {
      const filePath = resolve(process.cwd(), file);
      if (!existsSync(filePath)) continue;
      const raw = readFileSync(filePath, "utf-8");
      const lines = raw.split(/\r?\n/);
      let i = 0;
      while (i < lines.length) {
        let line = lines[i].trim();
        if (!line || line.startsWith("#")) {
          i++;
          continue;
        }
        const eqIndex = line.indexOf("=");
        if (eqIndex === -1) {
          i++;
          continue;
        }
        const key = line.slice(0, eqIndex).trim();
        let val = line.slice(eqIndex + 1).trim();

        if (key === "FIREBASE_PRIVATE_KEY" && val.startsWith("-----BEGIN PRIVATE KEY-----") && !val.endsWith("-----END PRIVATE KEY-----")) {
           let fullVal = val;
           i++;
           while (i < lines.length) {
             fullVal += "\n" + lines[i].trim();
             if (lines[i].includes("-----END PRIVATE KEY-----")) break;
             i++;
           }
           val = fullVal;
        } else if (val.startsWith('"') || val.startsWith("'")) {
          const quote = val[0];
          if (val.length === 1 || val[val.length - 1] !== quote) {
            let fullVal = val;
            i++;
            while (i < lines.length) {
              fullVal += "\n" + lines[i];
              if (lines[i].endsWith(quote)) break;
              i++;
            }
            val = fullVal.slice(1, -1);
          } else {
            val = val.slice(1, -1);
          }
        }
        if (process.env[key] === undefined || true) process.env[key] = val;
        i++;
      }
    } catch (e) {
      console.error(`Error loading ${file}:`, e);
    }
  }
}
loadEnv();

/* ─── Firebase Init ──────────────────────────────────────────────────────── */
if (!admin.apps.length) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase env vars.");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

async function main() {
  const files = [
    "src/data/practice/test-4-module-1.json",
    "src/data/practice/test-4-module-2.json",
    "src/data/practice/test-4-math-module-1.json",
    "src/data/practice/test-4-math-module-2.json"
  ];

  let allQuestions: any[] = [];
  for (const f of files) {
    const data = JSON.parse(readFileSync(resolve(process.cwd(), f), "utf-8"));
    allQuestions = allQuestions.concat(data);
  }

  console.log(`→ Seeding ${allQuestions.length} questions from Test 4...`);

  const batchSize = 500;
  for (let i = 0; i < allQuestions.length; i += batchSize) {
    const batch = db.batch();
    const chunk = allQuestions.slice(i, i + batchSize);
    chunk.forEach((q) => {
      // Use testId-id as document ID to prevent duplicates if re-run
      const docRef = db.collection("practice_questions").doc(`${q.testId}-${q.id}`);
      batch.set(docRef, {
        ...q,
        passageId: q.passageId || 0,
        createdAt: Date.now(),
        isReal: true // Mark as official source
      });
    });
    await batch.commit();
    console.log(`  Committed batch ${i / batchSize + 1}`);
  }

  // Update Stats
  console.log("→ Rebuilding global stats...");
  const snapshot = await db.collection("practice_questions").get();
  const stats = {
    totalCount: snapshot.size,
    byTopic: { "English Reading": 0, Writing: 0, Math: 0 },
    bySubTopic: {} as Record<string, number>,
    updatedAt: Date.now()
  };

  snapshot.docs.forEach((doc) => {
    const d = doc.data();
    const topic = d.topic as keyof typeof stats.byTopic;
    if (stats.byTopic[topic] !== undefined) stats.byTopic[topic]++;
    
    const sub = d.subTopic;
    if (sub) {
      stats.bySubTopic[sub] = (stats.bySubTopic[sub] || 0) + 1;
    }
  });

  await db.collection("practice_stats").doc("global").set(stats);

  console.log("\n✓ Test 4 successfully seeded to Firestore.");
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
