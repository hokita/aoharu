// All Firebase-touching client code lives here; everything is thin glue over
// the SDK so the logic in src/core/leaderboard.ts stays pure and tested.

import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import type { Entry } from './core/leaderboard';
import type { Room } from './core/life/room';
import type { Suggestion } from './core/suggestion';

const app = initializeApp({
  apiKey: 'AIzaSyAWfWjsHel2jdKvD7WJFCrHaZmROYdFMbE',
  authDomain: 'aoharu-34d5b0.firebaseapp.com',
  projectId: 'aoharu-34d5b0',
  storageBucket: 'aoharu-34d5b0.firebasestorage.app',
  messagingSenderId: '533019475695',
  appId: '1:533019475695:web:9df1394847fa8a30de651a',
});

/** Public, like apiKey: it identifies the site, it does not authorise it. */
const RECAPTCHA_SITE_KEY = '6Ld9L6EtAAAAADs7N14opbwdM8iuT5nEvD1KT6tn';

// App Check attests that a request comes from this app, which is what makes a
// publicly writable rooms/life document safe: security rules can bound the
// document's shape but cannot tell a legal move from an invented one.
if (import.meta.env.DEV) {
  // Prints a debug token to the browser console on first run. Register it under
  // App Check → Apps → Manage debug tokens, or local dev cannot write.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    true;
}
// This runs on every visitor's boot path — MenuScene imports fetchTop, which
// imports this module — so a synchronous throw here (a double init under HMR,
// a malformed key after an edit) must not take the whole app to a blank
// screen. Firestore reads/writes remain unattested, degrading like
// MenuScene's own leaderboard-fetch failure, rather than crashing outright.
try {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
} catch (error) {
  console.warn('App Check init failed', error);
}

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

const roomRef = doc(db, 'rooms', 'life');

/**
 * Live updates for the shared room, `null` while the document does not exist.
 *
 * Returns its unsubscribe — call it on scene shutdown. A listener that
 * outlives its scene keeps billing reads for a board nobody is looking at.
 */
export function subscribeRoom(
  onChange: (room: Room | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    roomRef,
    (snap) => onChange(snap.exists() ? (snap.data() as Room) : null),
    onError,
  );
}

/**
 * Writes `next`, but only if nobody else wrote first.
 *
 * Returns false when the guard rejects the write. That is not an error: the
 * room moved under us, and the next snapshot carries the truth — so the caller
 * does nothing rather than retrying. An absent document reads as version 0,
 * which is what lets the first visitor create it.
 */
export async function commitRoom(next: Room, expectedVersion: number): Promise<boolean> {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    const current = snap.exists() ? (snap.data() as Room).version : 0;
    if (current !== expectedVersion) return false;

    tx.set(roomRef, { ...next, version: expectedVersion + 1 });
    return true;
  });
}

/**
 * Sends one event idea from /survey.html.
 *
 * `createdAt` is the server's clock rather than the browser's: the rules pin
 * it to `request.time`, so a client cannot backdate or bunch submissions, and
 * the console sorts by something real.
 */
export async function submitSuggestion(suggestion: Suggestion): Promise<void> {
  await addDoc(collection(db, 'suggestions'), {
    ...suggestion,
    createdAt: serverTimestamp(),
  });
}
