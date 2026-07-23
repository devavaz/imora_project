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

const doc = await db.collection('cambridge_tests').doc('cambridge-16__test-3').get();
const data = doc.data();
console.log('Top-level keys:', Object.keys(data).sort().join(', '));
console.log('Has "data" field:', 'data' in data);
console.log('Has "bookId" field:', 'bookId' in data);
console.log('bookId value:', data.bookId);
