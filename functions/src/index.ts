import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { isValidScore, sanitizeName } from './core';
import { recordRun } from './scores';

const GAME_KEYS = new Set(['bird']);
const REGION = 'asia-northeast1';
const RUN_ID = /^[A-Za-z0-9-]{1,40}$/;

initializeApp();
const db = getFirestore();

logger.info('runtime', { node: process.version });

function callerUid(auth: { uid: string } | undefined): string {
  if (auth === undefined) throw new HttpsError('unauthenticated', 'sign in first');
  return auth.uid;
}

export const submitScore = onCall({ region: REGION, maxInstances: 1 }, async (request) => {
  const uid = callerUid(request.auth);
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
  const runId = data.runId;
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) {
    throw new HttpsError('invalid-argument', 'invalid run');
  }
  return recordRun(db, { gameKey, uid, name, score: data.score, runId, now: Date.now() });
});

export const startRun = onCall({ region: REGION, maxInstances: 1 }, async (request) => {
  const uid = callerUid(request.auth);
  const token = db.collection('runs').doc();
  await token.create({ uid, startedAt: Date.now(), used: false });
  return { runId: token.id };
});
