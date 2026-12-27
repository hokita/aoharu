import { canReset, type HostedRoom, noPendingReveal } from './hosted';
import {
  canAdvance,
  canRestNow,
  canStart,
  canUseCards,
  isMyTurn,
  mustChooseJob,
  mustExamNow,
  type Room,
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

export type TurnMove = 'spin' | 'advance' | 'choose' | 'exam' | 'rest' | 'buy' | 'play';

const MOVE_ALLOWED: Record<Exclude<TurnMove, 'advance'>, (room: Room, uid: string) => boolean> = {
  spin: isMyTurn,
  choose: mustChooseJob,
  exam: mustExamNow,
  rest: canRestNow,
  buy: canUseCards,
  play: canUseCards,
};

export function turnAllowed(room: Room, uid: string, move: TurnMove): boolean {
  if (move === 'advance') return canAdvance(room, uid);
  return noPendingReveal(room) && MOVE_ALLOWED[move](room, uid);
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
  if (action.type === 'skip') return 'failed-precondition';
  return allowed(turnAllowed(room, uid, action.type));
}

export function mayAct(
  room: HostedRoom | null,
  uid: string,
  action: RoomAction,
  now: number,
): boolean {
  return authorize(room, uid, action, now) === null;
}
