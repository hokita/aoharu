import type { HostedRoom } from '@aoharu/life-core';

export const LOBBY_IDLE_MS = 60 * 60 * 1000;

export interface RoomSummary {
  id: string;
  phase: 'lobby' | 'playing';
  members: readonly string[];
  freeSeats: number;
  updatedAt: number;
}

export interface LobbyView {
  myRooms: RoomSummary[];
  friendRooms: RoomSummary[];
  openRooms: RoomSummary[];
}

export function roomSummary(id: string, room: HostedRoom): RoomSummary {
  return {
    id,
    phase: room.phase,
    members: room.members,
    freeSeats: room.seats.filter((holder) => holder === null).length,
    updatedAt: room.updatedAt,
  };
}

const newestFirst = (a: RoomSummary, b: RoomSummary) => b.updatedAt - a.updatedAt;
const joinable = (room: RoomSummary) => room.phase === 'lobby' && room.freeSeats > 0;

export function lobbyView(
  rooms: readonly RoomSummary[],
  friends: ReadonlySet<string>,
  uid: string,
  now: number,
): LobbyView {
  const live = rooms.filter((room) => now - room.updatedAt <= LOBBY_IDLE_MS).sort(newestFirst);
  const mine = (room: RoomSummary) => room.members.includes(uid);
  const withFriend = (room: RoomSummary) => room.members.some((member) => friends.has(member));
  const others = live.filter((room) => !mine(room) && joinable(room));
  return {
    myRooms: live.filter(mine),
    friendRooms: others.filter(withFriend),
    openRooms: others.filter((room) => !withFriend(room)),
  };
}
