import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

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

const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const BUCKET = process.env.R2_BUCKET;
const GOLD_DIR = "/Users/avazbek/Desktop/gold";

// Map: { localFile, r2Keys[] } — one local MP3 uploaded to all section paths
const uploads = [
  // test-34 (gold/7) — full.mp3
  {
    local: `${GOLD_DIR}/7/full.mp3`,
    keys: [
      "cambridge/gold-1/test-34/listening-section-1.mp3",
      "cambridge/gold-1/test-34/listening-section-2.mp3",
      "cambridge/gold-1/test-34/listening-section-3.mp3",
      "cambridge/gold-1/test-34/listening-section-4.mp3",
    ],
  },
  // test-35 (gold/6) — audio.mp3
  {
    local: `${GOLD_DIR}/6/audio.mp3`,
    keys: [
      "cambridge/gold-1/test-35/listening-section-1.mp3",
      "cambridge/gold-1/test-35/listening-section-2.mp3",
      "cambridge/gold-1/test-35/listening-section-3.mp3",
      "cambridge/gold-1/test-35/listening-section-4.mp3",
    ],
  },
  // test-36 (gold/15) — Official Practice Materials 2 Listening.mp3
  {
    local: `${GOLD_DIR}/15/Official Practice Materials 2 Listening.mp3`,
    keys: [
      "cambridge/gold-1/test-36/listening-section-1.mp3",
      "cambridge/gold-1/test-36/listening-section-2.mp3",
      "cambridge/gold-1/test-36/listening-section-3.mp3",
      "cambridge/gold-1/test-36/listening-section-4.mp3",
    ],
  },
  // test-37 (gold/16) — Progress Check Test 3.mp3
  {
    local: `${GOLD_DIR}/16/Progress Check Test 3.mp3`,
    keys: [
      "cambridge/gold-1/test-37/listening-section-1.mp3",
      "cambridge/gold-1/test-37/listening-section-2.mp3",
      "cambridge/gold-1/test-37/listening-section-3.mp3",
      "cambridge/gold-1/test-37/listening-section-4.mp3",
    ],
  },
  // test-38 (gold/17) — separate section files
  {
    local: `${GOLD_DIR}/17/Section 1.mp3`,
    keys: ["cambridge/gold-1/test-38/listening-section-1.mp3"],
  },
  {
    local: `${GOLD_DIR}/17/Section 2.mp3`,
    keys: ["cambridge/gold-1/test-38/listening-section-2.mp3"],
  },
  {
    local: `${GOLD_DIR}/17/Section 3.mp3`,
    keys: ["cambridge/gold-1/test-38/listening-section-3.mp3"],
  },
  {
    local: `${GOLD_DIR}/17/Section 4.mp3`,
    keys: ["cambridge/gold-1/test-38/listening-section-4.mp3"],
  },
  // test-39 (gold/18) — Audio.mp3 combined
  {
    local: `${GOLD_DIR}/18/Audio.mp3`,
    keys: [
      "cambridge/gold-1/test-39/listening-section-1.mp3",
      "cambridge/gold-1/test-39/listening-section-2.mp3",
      "cambridge/gold-1/test-39/listening-section-3.mp3",
      "cambridge/gold-1/test-39/listening-section-4.mp3",
    ],
  },
  // test-40 (gold/19) — Audio.mp3 combined
  {
    local: `${GOLD_DIR}/19/Audio.mp3`,
    keys: [
      "cambridge/gold-1/test-40/listening-section-1.mp3",
      "cambridge/gold-1/test-40/listening-section-2.mp3",
      "cambridge/gold-1/test-40/listening-section-3.mp3",
      "cambridge/gold-1/test-40/listening-section-4.mp3",
    ],
  },
  // test-41 (gold/20) — New_Password_Listening_Test...mp3 combined
  {
    local: `${GOLD_DIR}/20/New_Password_Listening_Test_with_answers_ieltslisteningtestforpr.mp3`,
    keys: [
      "cambridge/gold-1/test-41/listening-section-1.mp3",
      "cambridge/gold-1/test-41/listening-section-2.mp3",
      "cambridge/gold-1/test-41/listening-section-3.mp3",
      "cambridge/gold-1/test-41/listening-section-4.mp3",
    ],
  },
];

async function exists(key) {
  try {
    await client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch { return false; }
}

for (const { local, keys } of uploads) {
  if (!existsSync(local)) {
    console.log(`⚠ MISSING local file: ${local}`);
    continue;
  }
  const body = readFileSync(local);
  for (const key of keys) {
    if (await exists(key)) {
      console.log(`  skip (exists): ${key}`);
      continue;
    }
    process.stdout.write(`  uploading → ${key} ... `);
    await client.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: "audio/mpeg",
    }));
    console.log("✓");
  }
}
console.log("\nDone.");
