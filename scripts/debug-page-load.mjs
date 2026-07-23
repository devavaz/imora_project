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

// Simulate what the page does
const book = 'cambridge-16';
const test = '3';
const testNumber = Number(test);

console.log('1. Test number validation:', testNumber, 'isFinite:', Number.isFinite(testNumber), 'testNumber >= 1:', testNumber >= 1);

const docId = `${book}__test-${testNumber}`;
console.log('2. Fetching document:', docId);

const doc = await db.collection('cambridge_tests').doc(docId).get();
console.log('3. Document exists:', doc.exists);

if (!doc.exists) {
  console.log('❌ FAIL: Document not found');
  process.exit(1);
}

const data = doc.data();
console.log('4. Data retrieved:', !!data);
console.log('5. data.reading is array:', Array.isArray(data.reading));
console.log('6. data.reading.length:', data.reading?.length);
console.log('7. Validation check (length === 3):', data.reading?.length === 3);

if (!data || !Array.isArray(data.reading) || data.reading.length !== 3) {
  console.log('❌ FAIL: Validation check failed - would trigger notFound()');
  process.exit(1);
}

console.log('✓ All checks passed - page should render');
