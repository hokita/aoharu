import { randomInt } from 'node:crypto';
import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

export const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_FRIENDS = 50;
const FRIEND_CODE_LENGTH = 8;
const CODE_ATTEMPTS = 5;

type Status = 'requested' | 'friends' | 'declined' | 'removed';

function drawCode(): string {
  return Array.from(
    { length: FRIEND_CODE_LENGTH },
    () => FRIEND_CODE_ALPHABET[randomInt(FRIEND_CODE_ALPHABET.length)],
  ).join('');
}

const userRef = (db: Firestore, uid: string) => db.collection('users').doc(uid);
const friendRef = (db: Firestore, uid: string, other: string) =>
  userRef(db, uid).collection('friends').doc(other);
const requestRef = (db: Firestore, to: string, from: string) =>
  userRef(db, to).collection('requests').doc(from);

async function friendCount(tx: Transaction, ref: DocumentReference): Promise<number | null> {
  const data = (await tx.get(ref)).data();
  return typeof data?.friendCount === 'number' ? data.friendCount : null;
}

async function unusedCode(db: Firestore, tx: Transaction): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const code = drawCode();
    if (!(await tx.get(db.collection('friendCodes').doc(code))).exists) return code;
  }
  throw new HttpsError('unavailable', 'try again');
}

export function ensureProfile(
  db: Firestore,
  uid: string,
  profile: { name: string; legacyClientId: string | null; now: number },
): Promise<{ friendCode: string }> {
  const user = userRef(db, uid);
  return db.runTransaction(async (tx) => {
    const existing = (await tx.get(user)).data();
    if (typeof existing?.friendCode === 'string') {
      tx.update(user, { name: profile.name });
      return { friendCode: existing.friendCode };
    }
    const friendCode = await unusedCode(db, tx);
    tx.create(db.collection('friendCodes').doc(friendCode), { uid });
    tx.set(user, {
      name: profile.name,
      friendCode,
      friendCount: 0,
      createdAt: profile.now,
      ...(profile.legacyClientId === null ? {} : { legacyClientId: profile.legacyClientId }),
    });
    return { friendCode };
  });
}

export function addFriend(
  db: Firestore,
  uid: string,
  request: { code: string; now: number },
): Promise<{ status: Status }> {
  return db.runTransaction(async (tx) => {
    const owner = (await tx.get(db.collection('friendCodes').doc(request.code))).data();
    if (typeof owner?.uid !== 'string') throw new HttpsError('not-found', 'unknown code');
    if (owner.uid === uid) throw new HttpsError('failed-precondition', 'cannot add yourself');
    const [me, friendship, pending] = await Promise.all([
      tx.get(userRef(db, uid)),
      tx.get(friendRef(db, uid, owner.uid)),
      tx.get(requestRef(db, owner.uid, uid)),
    ]);
    const name = me.data()?.name;
    if (typeof name !== 'string') throw new HttpsError('failed-precondition', 'no profile');
    if (friendship.exists) return { status: 'friends' };
    if (!pending.exists) tx.set(requestRef(db, owner.uid, uid), { name, at: request.now });
    return { status: 'requested' };
  });
}

export function respondFriend(
  db: Firestore,
  uid: string,
  answer: { from: string; accept: boolean; now: number },
): Promise<{ status: Status }> {
  const { from } = answer;
  return db.runTransaction(async (tx) => {
    const request = await tx.get(requestRef(db, uid, from));
    if (!request.exists) throw new HttpsError('not-found', 'no such request');
    if (!answer.accept) {
      tx.delete(requestRef(db, uid, from));
      return { status: 'declined' };
    }
    const [mine, theirs] = await Promise.all([
      friendCount(tx, userRef(db, uid)),
      friendCount(tx, userRef(db, from)),
    ]);
    if (mine === null || theirs === null) throw new HttpsError('failed-precondition', 'no profile');
    if (mine >= MAX_FRIENDS || theirs >= MAX_FRIENDS) {
      throw new HttpsError('resource-exhausted', 'too many friends');
    }
    tx.delete(requestRef(db, uid, from));
    tx.delete(requestRef(db, from, uid));
    tx.set(friendRef(db, uid, from), { since: answer.now });
    tx.set(friendRef(db, from, uid), { since: answer.now });
    tx.update(userRef(db, uid), { friendCount: mine + 1 });
    tx.update(userRef(db, from), { friendCount: theirs + 1 });
    return { status: 'friends' };
  });
}

export function removeFriend(
  db: Firestore,
  uid: string,
  other: string,
): Promise<{ status: Status }> {
  return db.runTransaction(async (tx) => {
    const friendship = await tx.get(friendRef(db, uid, other));
    if (!friendship.exists) return { status: 'removed' };
    const [mine, theirs] = await Promise.all([
      friendCount(tx, userRef(db, uid)),
      friendCount(tx, userRef(db, other)),
    ]);
    tx.delete(friendRef(db, uid, other));
    tx.delete(friendRef(db, other, uid));
    if (mine !== null) tx.update(userRef(db, uid), { friendCount: Math.max(0, mine - 1) });
    if (theirs !== null) tx.update(userRef(db, other), { friendCount: Math.max(0, theirs - 1) });
    return { status: 'removed' };
  });
}
