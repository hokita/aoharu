import { actOnRoom, parseHostedRoom, type RoomAction } from '@aoharu/life-core';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { drawCode, randomFraction } from './random';

const ROOM_CODE_LENGTH = 6;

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
    else tx.set(ref, { ...result.room, version: seq, updatedAt: call.now });
    return { seq };
  });
}
