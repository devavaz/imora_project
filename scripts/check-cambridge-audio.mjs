/**
 * Diagnostic: confirm Cambridge audio is in Storage, signs like the route, and
 * is actually fetchable. Run: node scripts/check-cambridge-audio.mjs
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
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
const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    storageBucket: bucketName,
  });
}
const bucket = admin.storage().bucket();

console.log(`Bucket: ${bucketName}\n`);

// 1) Count objects under cambridge/
const [files] = await bucket.getFiles({ prefix: "cambridge/" });
const mp3s = files.filter((f) => f.name.endsWith(".mp3"));
console.log(`Objects under cambridge/: ${files.length} (mp3: ${mp3s.length})`);

if (mp3s.length === 0) {
  console.error("✗ No audio in Storage — run scripts/upload-cambridge-audio.mjs");
  process.exit(1);
}

// 2) Sign + fetch the first one (exactly what /api/cambridge-audio does)
const sample = mp3s[0];
const [meta] = await sample.getMetadata();
console.log(`\nSample: ${sample.name}`);
console.log(`  size: ${(Number(meta.size) / 1e6).toFixed(1)} MB · contentType: ${meta.contentType}`);

const [url] = await sample.getSignedUrl({
  version: "v4",
  action: "read",
  expires: Date.now() + 60 * 60 * 1000,
});
console.log(`  signed URL: ${url.slice(0, 80)}…`);

const res = await fetch(url, { headers: { Range: "bytes=0-1023" } });
console.log(`\nFetch signed URL → HTTP ${res.status} ${res.statusText}`);
console.log(`  content-type: ${res.headers.get("content-type")}`);
console.log(`  content-length: ${res.headers.get("content-length")}`);
console.log(`  accept-ranges: ${res.headers.get("accept-ranges")}`);
const buf = await res.arrayBuffer();
console.log(`  bytes received: ${buf.byteLength}`);

if (res.ok && buf.byteLength > 0) {
  console.log("\n✅ Audio is in Storage and fetchable (range requests supported).");
  process.exit(0);
} else {
  console.error("\n✗ Could not fetch the audio bytes.");
  process.exit(1);
}
