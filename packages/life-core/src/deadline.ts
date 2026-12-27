import { revealStep } from './actions/advance';
import type { HostedRoom } from './hosted';
import type { Room } from './room';

export const TURN_SECONDS = 60;
export const STALL_GRACE_MS = 30_000;

export type Presence = Readonly<Record<string, 'online' | 'offline'>>;

const TURN_MS = TURN_SECONDS * 1000;

function pendingReveal(room: Room): boolean {
  const last = room.state?.last ?? null;
  return last !== null && revealStep(last) < 2;
}

export function nextDeadline(before: HostedRoom, after: Room, now: number): number | null {
  if (after.phase !== 'playing' || after.state === null) return null;
  if (before.phase !== 'playing' || before.state === null) return now + TURN_MS;
  const revealStarted = pendingReveal(after) && !pendingReveal(before);
  const turnEnded = after.state.turnCount > before.state.turnCount;
  return revealStarted || turnEnded ? now + TURN_MS : before.turnDeadline;
}

function away(room: HostedRoom, uid: string | undefined, presence: Presence): boolean {
  if (uid === undefined || !room.members.includes(uid)) return true;
  return presence[uid] !== 'online';
}

function overdue(room: HostedRoom, owner: string | undefined, now: number, presence: Presence) {
  if (room.turnDeadline === null) return false;
  const grace = away(room, owner, presence) ? 0 : STALL_GRACE_MS;
  return now >= room.turnDeadline + grace;
}

export function canSkip(room: HostedRoom, now: number, presence: Presence): boolean {
  const state = room.state;
  if (room.phase !== 'playing' || state === null || state.finished) return false;
  if (pendingReveal(room)) return false;
  return overdue(room, room.owners[state.turn], now, presence);
}

export function stalledReveal(room: HostedRoom, now: number, presence: Presence): boolean {
  const last = room.state?.last ?? null;
  if (room.phase !== 'playing' || last === null || !pendingReveal(room)) return false;
  const roller = room.owners[last.player];
  if (!away(room, roller, presence) || room.turnDeadline === null) return false;
  return now >= room.turnDeadline + STALL_GRACE_MS;
}
