// Shared Firebase Admin init for scripts. Loads creds from .env then .env.local
// (first wins), initialises the Admin SDK once, and exports the Firestore db.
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

if (!admin.apps.length) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("✗ Missing Firebase admin env vars (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}

export const db = admin.firestore();
export const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

/** Upsert the full curriculum doc from a parsed curriculum.json object. */
export async function pushCurriculum(curriculum) {
  await db.collection("curriculum").doc("ielts").set({ skills: curriculum.skills ?? [] });
}

/** Upsert a single lesson MDX body. */
export async function pushLesson(skill, courseId, lessonId, body) {
  await db.collection("lessons").doc(`${skill}__${courseId}__${lessonId}`).set({
    skill, courseId, lessonId, body,
  });
}
