import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onValueWritten } from 'firebase-functions/v2/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { isValidScore, sanitizeName } from './core';
import { answerField, codeField, fieldsOf, legacyClientIdField, uidField } from './friendInput';
import {
  addFriend as addFriendFor,
  ensureProfile as ensureProfileFor,
  removeFriend as removeFriendFor,
  respondFriend as respondFriendFor,
} from './friends';
import { createRoom, recordAction } from './lifeAction';
import { parseRoomAction } from './parseRoomAction';
import { mirrorPresence } from './presenceMirror';
import { DEFAULT_GAME, GAME_RULES, isGameKey } from './runs';
import { recordRun } from './scores';

const REGION = 'asia-northeast1';
const DATABASE_REGION = 'us-central1';
const RUN_ID = /^[A-Za-z0-9-]{1,40}$/;
const ROOM_ID = /^[A-Za-z0-9-]{1,40}$/;

initializeApp();
const db = getFirestore();

logger.info('runtime', { node: process.version });

function callerUid(auth: { uid: string } | undefined): string {
  if (auth === undefined) throw new HttpsError('unauthenticated', 'sign in first');
  return auth.uid;
}

export const submitScore = onCall({ region: REGION, maxInstances: 1 }, async (request) => {
  const uid = callerUid(request.auth);
  const data = fieldsOf(request.data);

  const gameKey = data.gameKey;
  if (!isGameKey(gameKey)) {
    throw new HttpsError('invalid-argument', 'unknown game');
  }
  if (!isValidScore(data.score, GAME_RULES[gameKey].maxScore)) {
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
  const gameKey = fieldsOf(request.data).gameKey ?? DEFAULT_GAME;
  if (!isGameKey(gameKey)) throw new HttpsError('invalid-argument', 'unknown game');
  const token = db.collection('runs').doc();
  await token.create({ uid, startedAt: Date.now(), used: false, gameKey });
  return { runId: token.id };
});

const callable = { region: REGION, maxInstances: 1 };

export const ensureProfile = onCall(callable, async (request) => {
  const uid = callerUid(request.auth);
  const data = fieldsOf(request.data);
  const name = sanitizeName(data.name);
  if (name === null) throw new HttpsError('invalid-argument', 'invalid name');
  const legacyClientId = legacyClientIdField(data.legacyClientId);
  return ensureProfileFor(db, uid, { name, legacyClientId, now: Date.now() });
});

export const addFriend = onCall(callable, async (request) => {
  const uid = callerUid(request.auth);
  const code = codeField(fieldsOf(request.data).code);
  return addFriendFor(db, uid, { code, now: Date.now() });
});

export const respondFriend = onCall(callable, async (request) => {
  const uid = callerUid(request.auth);
  const data = fieldsOf(request.data);
  const from = uidField(data.from);
  return respondFriendFor(db, uid, { from, accept: answerField(data.accept), now: Date.now() });
});

export const removeFriend = onCall(callable, async (request) => {
  const uid = callerUid(request.auth);
  return removeFriendFor(db, uid, uidField(fieldsOf(request.data).uid));
});

export const lifeAction = onCall(callable, async (request) => {
  const uid = callerUid(request.auth);
  const data = fieldsOf(request.data);
  const action = parseRoomAction(data.action);
  if (action === null) throw new HttpsError('invalid-argument', 'invalid action');
  if (action.type === 'create') {
    if (data.roomId !== undefined || data.expectedSeq !== undefined) {
      throw new HttpsError('invalid-argument', 'create takes no room');
    }
    return createRoom(db, uid, Date.now());
  }
  const { roomId, expectedSeq } = data;
  if (typeof roomId !== 'string' || !ROOM_ID.test(roomId)) {
    throw new HttpsError('invalid-argument', 'invalid room');
  }
  if (typeof expectedSeq !== 'number' || !Number.isInteger(expectedSeq) || expectedSeq < 0) {
    throw new HttpsError('invalid-argument', 'invalid sequence');
  }
  return recordAction(db, { roomId, uid, expectedSeq, action, now: Date.now() });
});

export const presenceMirror = onValueWritten(
  { ref: '/status/{uid}/connections/{connection}', region: DATABASE_REGION, maxInstances: 1 },
  async (event) => {
    const uid = event.params.uid;
    const status = await event.data.after.ref.root.child(`status/${uid}`).get();
    await mirrorPresence(db, uid, status.val());
  },
);
