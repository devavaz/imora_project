import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync, writeFileSync } from 'fs';

function loadEnv(file) {
  try {
    const raw = readFileSync(file, 'utf-8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}

loadEnv('.env');
loadEnv('.env.local');

initializeApp({
  credential: cert({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  })
});

const db = getFirestore();

async function run() {
  const t18_3 = await db.collection('cambridge_tests').doc('cambridge-18__test-3').get();
  writeFileSync('scratch-18-3.json', JSON.stringify(t18_3.data(), null, 2));

  const t17_4 = await db.collection('cambridge_tests').doc('cambridge-17__test-4').get();
  writeFileSync('scratch-17-4.json', JSON.stringify(t17_4.data(), null, 2));

  const t16_2 = await db.collection('cambridge_tests').doc('cambridge-16__test-2').get();
  writeFileSync('scratch-16-2.json', JSON.stringify(t16_2.data(), null, 2));

  const t1_3 = await db.collection('cambridge_tests').doc('cambridge-1__test-3').get();
  writeFileSync('scratch-1-3.json', JSON.stringify(t1_3.data(), null, 2));
}

run().catch(console.error);
