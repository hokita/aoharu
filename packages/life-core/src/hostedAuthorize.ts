import { canReset, type HostedRoom, noPendingReveal } from './hosted';
import {
  canAdvance,
  canRestNow,
  canStart,
  canUseCards,
  isMyTurn,
  mustChooseJob,
  mustExamNow,
} from './room';
import type { RoomAction } from './roomAction';

export type Refusal = 'permission-denied' | 'failed-precondition' | 'already-exists' | 'not-found';

const allowed = (ok: boolean): Refusal | null => (ok ? null : 'permission-denied');

function joinRefusal(room: HostedRoom, uid: string, action: { code: string; seat: number }) {
  if (action.code !== room.code) return 'permission-denied';
  if (room.phase !== 'lobby') return 'failed-precondition';
  const holder = room.seats[action.seat];
  return holder === null || holder === uid ? null : 'failed-precondition';
}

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
  if (action.type === 'reset') return allowed(canReset(room, uid, now));
  if (!room.members.includes(uid)) return 'permission-denied';
  if (action.type === 'leave') return null;
  if (action.type === 'start') return canStart(room) ? null : 'failed-precondition';
  if (action.type === 'advance') return allowed(canAdvance(room, uid));
  return turnRefusal(room, uid, action);
}
