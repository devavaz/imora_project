import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';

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
  const doc = await db.collection('cambridge_tests').doc('cambridge-17__test-2').get();
  if (!doc.exists) {
    console.log('Document not found');
  } else {
    const data = doc.data();
    // find questions 1-5 and 37-40 in reading
    const reading = data.data?.reading;
    if (reading) {
      for (const p of reading) {
        console.log(`Paragraph ${p.number}:`);
        for (const g of p.groups || []) {
          console.log(`  Group ${g.range}: type=${g.type}`);
          console.dir(g, { depth: null });
        }
      }
    } else {
      console.log('No reading section found');
    }
  }
}

run().catch(console.error);
