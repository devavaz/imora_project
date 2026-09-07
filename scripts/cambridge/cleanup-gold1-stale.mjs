import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

function loadEnv(file) {
  try {
    const raw = readFileSync(resolve(process.cwd(), file), "utf-8");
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
loadEnv(".env");
loadEnv(".env.local");

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

const valid = new Set(Array.from({ length: 33 }, (_, i) => `gold-1__test-${i + 1}`));
const snap = await db.collection("cambridge_tests").where("book_id", "==", "gold-1").get();
const stale = snap.docs.filter(d => !valid.has(d.id));

console.log("Stale docs to delete:", stale.map(d => d.id));

if (stale.length === 0) {
  console.log("Nothing to delete.");
  process.exit(0);
}

const batch = db.batch();
stale.forEach(d => batch.delete(d.ref));
await batch.commit();
console.log(`✓ Deleted ${stale.length} stale docs.`);
process.exit(0);
