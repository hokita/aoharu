import {
  applyAdvance,
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  applySpin,
  canAdvance,
  canRestNow,
  canStart,
  canUseCards,
  claimSeat,
  createRoom,
  type HostedRoom,
  isMyTurn,
  mustChooseJob,
  mustExamNow,
  noPendingReveal,
  parseHostedRoom,
  type Room,
  releaseSeat,
  rollRoulette,
  STALE_ROOM_MS,
  startMatch,
} from '@aoharu/life-core';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { drawCode, randomFraction } from './random';
import type { RoomAction } from './roomAction';

export type Refusal = 'permission-denied' | 'failed-precondition' | 'already-exists' | 'not-found';

const ROOM_CODE_LENGTH = 6;
const allowed = (ok: boolean): Refusal | null => (ok ? null : 'permission-denied');

function joinRefusal(room: HostedRoom, uid: string, action: { code: string; seat: number }) {
  if (action.code !== room.code) return 'permission-denied';
  if (room.phase !== 'lobby') return 'failed-precondition';
  const holder = room.seats[action.seat];
  return holder === null || holder === uid ? null : 'failed-precondition';
}

const isHost = (room: HostedRoom, uid: string) =>
  room.hostUid === uid && room.members.includes(uid);
const isStale = (room: HostedRoom, now: number) => now - room.updatedAt > STALE_ROOM_MS;

function turnRefusal(room: HostedRoom, uid: string, action: RoomAction): Refusal | null {
  if (!noPendingReveal(room)) return 'permission-denied';
  if (action.type === 'spin') return allowed(isMyTurn(room, uid));
  if (action.type === 'choose') return allowed(mustChooseJob(room, uid));
  if (action.type === 'exam') return allowed(mustExamNow(room, uid));
  if (action.type === 'rest') return allowed(canRestNow(room, uid));
  if (action.type === 'buy' || action.type === 'play') return allowed(canUseCards(room, uid));
  return 'failed-precondition';
}

export function authorize(
  room: HostedRoom | null,
  uid: string,
  action: RoomAction,
  now: number,
): Refusal | null {
  if (action.type === 'create') return room === null ? null : 'already-exists';
  if (room === null) return 'not-found';
  if (action.type === 'join') return joinRefusal(room, uid, action);
  if (action.type === 'reset') return allowed(isHost(room, uid) || isStale(room, now));
  if (!room.members.includes(uid)) return 'permission-denied';
  if (action.type === 'leave') return null;
  if (action.type === 'start') return canStart(room) ? null : 'failed-precondition';
  if (action.type === 'advance') return allowed(canAdvance(room, uid));
  return turnRefusal(room, uid, action);
}

function freshRoom(uid: string, code: string, now: number): HostedRoom {
  return {
    ...createRoom(),
    code,
    hostUid: uid,
    members: [uid],
    updatedAt: now,
    turnDeadline: null,
  };
}

function leave(room: HostedRoom, uid: string): HostedRoom | null {
  const members = room.members.filter((member) => member !== uid);
  const first = members[0];
  if (first === undefined) return null;
  const seated = room.phase === 'lobby' ? releaseSeat(room, uid) : room;
  return { ...room, ...seated, members, hostUid: room.hostUid === uid ? first : room.hostUid };
}

function membersSeated(room: HostedRoom): HostedRoom {
  const seated = (seat: number) => {
    const holder = room.seats[seat];
    return holder !== null && holder !== undefined && room.members.includes(holder);
  };
  return {
    ...room,
    seats: room.seats.map((holder, seat) => (seated(seat) ? holder : null)),
    names: room.names.map((name, seat) => (seated(seat) ? name : null)),
  };
}

function reset(room: HostedRoom, uid: string, now: number): HostedRoom {
  if (!isHost(room, uid)) return { ...freshRoom(uid, room.code, now), version: room.version };
  const lobby: HostedRoom = {
    ...room,
    phase: 'lobby',
    state: null,
    owners: [],
    turnDeadline: null,
  };
  return membersSeated(lobby);
}

function join(room: HostedRoom, uid: string, action: { seat: number; name: string }) {
  const members = room.members.includes(uid) ? room.members : [...room.members, uid];
  return { ...room, ...claimSeat(room, action.seat, uid, action.name), members };
}

function played(room: HostedRoom, action: RoomAction): Room {
  if (action.type === 'spin') {
    return applySpin(room, {
      type: 'spin',
      roll: rollRoulette(randomFraction),
      draw: randomFraction(),
    });
  }
  if (action.type === 'advance') return applyAdvance(room);
  if (action.type === 'choose') return applyChoose(room, action.job);
  if (action.type === 'exam') return applyExam(room, rollRoulette(randomFraction));
  if (action.type === 'rest') return applyRest(room);
  if (action.type === 'buy') return applyBuy(room, randomFraction());
  if (action.type === 'play') return applyPlay(room, action);
  throw new HttpsError('failed-precondition', 'not available yet');
}

function transition(room: HostedRoom, uid: string, action: RoomAction, now: number) {
  if (action.type === 'join') return join(room, uid, action);
  if (action.type === 'leave') return leave(room, uid);
  if (action.type === 'reset') return reset(room, uid, now);
  if (action.type === 'start') {
    const lobby = membersSeated(room);
    return { ...lobby, ...startMatch(lobby) };
  }
  const next = played(room, action);
  if (next.state === room.state) throw new HttpsError('failed-precondition', 'nothing changed');
  return { ...room, ...next };
}

export function recordAction(
  db: Firestore,
  call: { roomId: string; uid: string; expectedSeq: number; action: RoomAction; now: number },
): Promise<{ seq: number }> {
  const ref = db.collection('rooms').doc(call.roomId);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const room = snapshot.exists ? parseHostedRoom(snapshot.data()) : null;
    if (snapshot.exists && room === null)
      throw new HttpsError('failed-precondition', 'unreadable room');
    if ((room?.version ?? 0) !== call.expectedSeq)
      throw new HttpsError('aborted', 'stale sequence');
    const refusal = authorize(room, call.uid, call.action, call.now);
    if (refusal !== null) throw new HttpsError(refusal, 'not allowed');
    const next =
      room === null
        ? freshRoom(call.uid, drawCode(ROOM_CODE_LENGTH), call.now)
        : transition(room, call.uid, call.action, call.now);
    const seq = call.expectedSeq + 1;
    if (next === null) tx.delete(ref);
    else tx.set(ref, { ...next, version: seq, updatedAt: call.now });
    return { seq };
  });
}
