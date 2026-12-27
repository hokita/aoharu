import { actOnRoom, type HostedRoom, parseHostedRoom, type RoomAction } from '@aoharu/life-core';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { drawCode, randomFraction } from './random';

const ROOM_CODE_LENGTH = 6;
const CREATE_ATTEMPTS = 5;
const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000;

function roomDocument(room: HostedRoom, seq: number, now: number) {
  return { ...room, version: seq, updatedAt: now, expireAt: new Date(now + ROOM_LIFETIME_MS) };
}

export function recordAction(
  db: Firestore,
  call: { roomId: string; uid: string; expectedSeq: number; action: RoomAction; now: number },
): Promise<{ seq: number }> {
  const ref = db.collection('rooms').doc(call.roomId);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const room = snapshot.exists ? parseHostedRoom(snapshot.data()) : null;
    if (snapshot.exists && room === null) {
      throw new HttpsError('failed-precondition', 'unreadable room');
    }
    if ((room?.version ?? 0) !== call.expectedSeq)
      throw new HttpsError('aborted', 'stale sequence');
    const result = actOnRoom(room, call.uid, call.action, {
      now: call.now,
      random: randomFraction,
      drawCode: () => drawCode(ROOM_CODE_LENGTH),
    });
    if (!result.ok) throw new HttpsError(result.refusal, 'not allowed');
    const seq = call.expectedSeq + 1;
    if (result.room === null) tx.delete(ref);
    else tx.set(ref, roomDocument(result.room, seq, call.now));
    return { seq };
  });
}

function createAt(db: Firestore, uid: string, now: number): Promise<string | null> {
  const roomId = drawCode(ROOM_CODE_LENGTH);
  const ref = db.collection('rooms').doc(roomId);
  return db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return null;
    const result = actOnRoom(
      null,
      uid,
      { type: 'create' },
      {
        now,
        random: randomFraction,
        drawCode: () => roomId,
      },
    );
    if (!result.ok || result.room === null) throw new HttpsError('internal', 'create refused');
    tx.set(ref, roomDocument(result.room, 1, now));
    return roomId;
  });
}

export async function createRoom(
  db: Firestore,
  uid: string,
  now: number,
): Promise<{ roomId: string; seq: number }> {
  for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
    const roomId = await createAt(db, uid, now);
    if (roomId !== null) return { roomId, seq: 1 };
  }
  throw new HttpsError('resource-exhausted', 'no free room code');
}
