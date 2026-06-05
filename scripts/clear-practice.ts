/**
 * Clear all `practice_questions`, `practice_passages`, and reset `practice_stats/global`.
 *
 * Usage:
 *   npx tsx scripts/clear-practice.ts
 *
 * Env (.env.local):
 *   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
 *   FIREBASE_CLIENT_EMAIL=...
 *   FIREBASE_PRIVATE_KEY=...
 */

import { readFileSync } from "fs";
import { resolve } from "path";

/* ─── Load .env.local ─────────────────────────────────────────────────────── */
function loadEnv() {
  const envFiles = [".env.local", ".env"];
  for (const file of envFiles) {
    try {
      const raw = readFileSync(resolve(process.cwd(), file), "utf-8");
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

        // Special handling for unquoted multi-line private keys
        if (key === "FIREBASE_PRIVATE_KEY" && val.startsWith("-----BEGIN PRIVATE KEY-----") && !val.endsWith("-----END PRIVATE KEY-----")) {
           let fullVal = val;
           i++;
           while (i < lines.length) {
             fullVal += "\n" + lines[i].trim();
             if (lines[i].includes("-----END PRIVATE KEY-----")) {
               break;
             }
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
              if (lines[i].endsWith(quote)) {
                break;
              }
              i++;
            }
            val = fullVal.slice(1, -1);
          } else {
            val = val.slice(1, -1);
          }
        }

        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
        i++;
      }
    } catch {
      /* file missing or error — continue to next */
    }
  }
}
loadEnv();

import * as admin from "firebase-admin";

/* ─── Firebase admin init ─────────────────────────────────────────────────── */
if (!admin.apps.length) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase admin env vars (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

async function deleteCollection(collectionPath: string, batchSize: number = 500) {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy("__name__").limit(batchSize);

  return new Promise((resolve, reject) => {
    deleteQueryBatch(query, resolve).catch(reject);
  });
}

async function deleteQueryBatch(query: admin.firestore.Query, resolve: any) {
  const snapshot = await query.get();

  const batchSize = snapshot.size;
  if (batchSize === 0) {
    resolve();
    return;
  }

  const batch = db.batch();
  snapshot.docs.forEach((doc) => {
    batch.delete(doc.ref);
  });
  await batch.commit();

  process.nextTick(() => {
    deleteQueryBatch(query, resolve);
  });
}

async function main() {
  console.log("→ Clearing Firestore practice data...");

  process.stdout.write("  Deleting practice_questions... ");
  await deleteCollection("practice_questions");
  console.log("Done");

  process.stdout.write("  Deleting practice_passages... ");
  await deleteCollection("practice_passages");
  console.log("Done");

  process.stdout.write("  Resetting practice_stats/global... ");
  await db.collection("practice_stats").doc("global").set({
    totalCount: 0,
    byTopic: { "English Reading": 0, Writing: 0, Math: 0 },
    bySubTopic: {},
    passageCount: 0,
    updatedAt: Date.now(),
  });
  console.log("Done");

  console.log("\n✓ All practice data cleared from Firestore.");
}

main().catch((e) => {
  console.error("\nFATAL:", e);
  process.exit(1);
});
