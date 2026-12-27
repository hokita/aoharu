import { type HostedRoom, mayAct, type RoomAction, seatOf } from '@aoharu/life-core';

export function seatTapAction(
  room: HostedRoom | null,
  uid: string,
  seat: number,
): RoomAction | 'prompt' {
  return room !== null && seatOf(room, uid) === seat ? { type: 'leave' } : 'prompt';
}

export function joinAction(room: HostedRoom | null, seat: number, name: string): RoomAction | null {
  return room === null ? null : { type: 'join', code: room.code, seat, name };
}

export function seatAllowed(
  room: HostedRoom | null,
  uid: string,
  seat: number,
  now: number,
): boolean {
  if (room === null) return false;
  const tap = seatTapAction(room, uid, seat);
  const action = tap === 'prompt' ? joinAction(room, seat, '') : tap;
  return action !== null && mayAct(room, uid, action, now);
}
