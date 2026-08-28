// All Firebase-touching client code lives here; everything is thin glue over
// the SDK so the logic in src/core/leaderboard.ts stays pure and tested.

import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import type { Entry } from './core/leaderboard';

const app = initializeApp({
  apiKey: 'AIzaSyAWfWjsHel2jdKvD7WJFCrHaZmROYdFMbE',
  authDomain: 'aoharu-34d5b0.firebaseapp.com',
  projectId: 'aoharu-34d5b0',
  storageBucket: 'aoharu-34d5b0.firebasestorage.app',
  messagingSenderId: '533019475695',
  appId: '1:533019475695:web:9df1394847fa8a30de651a',
});

const db = getFirestore(app);
const fns = getFunctions(app, 'asia-northeast1');

// Opt-in so a plain `pnpm dev` still talks to production data:
// VITE_EMULATORS=1 pnpm dev
if (import.meta.env.VITE_EMULATORS === '1') {
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectFunctionsEmulator(fns, 'localhost', 5001);
}

export async function fetchTop(gameKey: string): Promise<Entry[]> {
  const snap = await getDoc(doc(db, 'leaderboards', gameKey));
  return (snap.data()?.entries ?? []) as Entry[];
}

export interface SubmitResult {
  qualified: boolean;
  entries: Entry[];
}

export async function submitScoreOnline(
  gameKey: string,
  score: number,
  name: string,
): Promise<SubmitResult> {
  const call = httpsCallable<{ gameKey: string; score: number; name: string }, SubmitResult>(
    fns,
    'submitScore',
  );
  return (await call({ gameKey, score, name })).data;
}
