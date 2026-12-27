import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { isValidScore, sanitizeName } from './core';
import { recordRun } from './scores';

const GAME_KEYS = new Set(['bird']);
const REGION = 'asia-northeast1';

initializeApp();
const db = getFirestore();

logger.info('runtime', { node: process.version });

export const submitScore = onCall({ region: REGION, maxInstances: 1 }, async (request) => {
  const uid = request.auth?.uid;
  if (uid === undefined) {
    throw new HttpsError('unauthenticated', 'sign in first');
  }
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
  return recordRun(db, { gameKey, uid, name, score: data.score, now: Date.now() });
});
