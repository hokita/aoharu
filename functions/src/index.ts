import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { applyScore, isValidScore, sanitizeName, type Entry } from './core';

const GAME_KEYS = new Set(['bird']);

initializeApp();
const db = getFirestore();

export const submitScore = onCall({ region: 'asia-northeast1' }, async (request) => {
  const data = (request.data ?? {}) as Record<string, unknown>;

  const gameKey = data.gameKey;
  if (typeof gameKey !== 'string' || !GAME_KEYS.has(gameKey)) {
    throw new HttpsError('invalid-argument', 'unknown game');
  }
  if (!isValidScore(data.score)) {
    throw new HttpsError('invalid-argument', 'invalid score');
  }
  const name = sanitizeName(data.name);
  if (name === null) {
    throw new HttpsError('invalid-argument', 'invalid name');
  }
  const score = data.score;

  const ref = db.collection('leaderboards').doc(gameKey);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const entries = (snap.data()?.entries ?? []) as Entry[];
    const result = applyScore(entries, { name, score, at: Date.now() });
    if (result.qualified) tx.set(ref, { entries: result.entries });
    return result;
  });
});
