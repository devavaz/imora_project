#!/usr/bin/env node
import 'dotenv/config';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const serviceAccount = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
};

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const docId = 'cambridge-16__test-3';
console.log(`Fetching ${docId}...`);

const doc = await db.collection('cambridge_tests').doc(docId).get();

if (!doc.exists) {
  console.log('❌ Document does not exist!');
  process.exit(1);
}

const data = doc.data();
console.log('✓ Document exists');
console.log('Reading passages:', data.reading?.length);
console.log('Passage 1 title:', data.reading?.[0]?.title);
console.log('Passage 1 paragraphs:', data.reading?.[0]?.paragraphs?.length);
console.log('Passage 2 title:', data.reading?.[1]?.title);
console.log('Passage 2 paragraphs:', data.reading?.[1]?.paragraphs?.length);
console.log('Passage 3 title:', data.reading?.[2]?.title);
console.log('Passage 3 paragraphs:', data.reading?.[2]?.paragraphs?.length);
console.log('Passage 3 subtitle:', data.reading?.[2]?.subtitle);
