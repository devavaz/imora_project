#!/usr/bin/env node
import 'dotenv/config';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';

const serviceAccount = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
};

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const [, , testPath] = process.argv;
if (!testPath) {
  console.error('Usage: node seed-single-test.mjs <book-id>/<test-number>');
  console.error('Example: node seed-single-test.mjs cambridge-16/test-3');
  process.exit(1);
}

const [bookId, testFile] = testPath.split('/');
const testNumber = parseInt(testFile.replace('test-', ''));

const filePath = `./src/data/cambridge/books/${bookId}/${testFile}.json`;
const data = JSON.parse(readFileSync(filePath, 'utf-8'));

const docId = `${bookId}__test-${testNumber}`;
console.log(`Seeding ${docId}...`);

// Match the structure that the seed script uses: { book_id, test_number, data }
await db.collection('cambridge_tests').doc(docId).set({
  book_id: bookId,
  test_number: testNumber,
  data,
});

console.log(`✓ Seeded ${docId}`);
