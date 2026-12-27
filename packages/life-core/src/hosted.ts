import { parseRoom } from './parse';
import type { Room } from './room';
import { revealStep } from './state';

export const STALE_ROOM_MS = 10 * 60 * 1000;

export interface HostedRoom extends Room {
  code: string;
  hostUid: string;
  members: string[];
  updatedAt: number;
  turnDeadline: number | null;
}

export function isHostOf(room: HostedRoom, uid: string): boolean {
  return room.hostUid === uid && room.members.includes(uid);
}

export function canReset(room: HostedRoom, uid: string, now: number): boolean {
  const stale = now - room.updatedAt > STALE_ROOM_MS;
  return isHostOf(room, uid) || stale || room.state?.finished === true;
}

export function noPendingReveal(room: Room): boolean {
  const last = room.state?.last;
  return last == null || revealStep(last) >= 2;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseHostedRoom(data: unknown): HostedRoom | null {
  const room = parseRoom(data);
  if (room === null || !isRecord(data)) return null;
  const { code, hostUid, members, updatedAt, turnDeadline } = data;
  if (typeof code !== 'string' || typeof hostUid !== 'string') return null;
  if (!Array.isArray(members) || !members.every((uid) => typeof uid === 'string')) return null;
  if (typeof updatedAt !== 'number') return null;
  return {
    ...room,
    code,
    hostUid,
    members,
    updatedAt,
    turnDeadline: typeof turnDeadline === 'number' ? turnDeadline : null,
  };
}
