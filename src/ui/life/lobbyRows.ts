import { SEAT_COUNT } from '@aoharu/life-core';
import type { LobbyView, RoomSummary } from '../../core/lobbyView';
import { SIGNING_IN_TEXT } from './lobbySeat';

export type LobbyRow =
  | { kind: 'header'; text: string }
  | { kind: 'room'; roomId: string; detail: string };

const SECTIONS: { key: keyof LobbyView; text: string }[] = [
  { key: 'myRooms', text: 'あなたのへや' },
  { key: 'friendRooms', text: 'ともだちのへや' },
  { key: 'openRooms', text: 'あいているへや' },
];

const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

function detailOf(room: RoomSummary): string {
  const count = `${SEAT_COUNT - room.freeSeats}/${SEAT_COUNT}にん`;
  return room.phase === 'playing' ? `${count} あそびちゅう` : count;
}

export function lobbyRows(view: LobbyView, maxRooms: number): LobbyRow[] {
  const rows: LobbyRow[] = [];
  let left = maxRooms;
  for (const { key, text } of SECTIONS) {
    const shown = view[key].slice(0, left);
    if (shown.length === 0) continue;
    left -= shown.length;
    rows.push({ kind: 'header', text });
    for (const room of shown) rows.push({ kind: 'room', roomId: room.id, detail: detailOf(room) });
  }
  return rows;
}

export function parseRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return ROOM_CODE.test(code) ? code : null;
}

export interface LobbyListState {
  loaded: boolean;
  offline: boolean;
  empty: boolean;
  notice: string | null;
}

export function lobbyListStatus(state: LobbyListState): string {
  if (state.offline) return 'せつぞくできません';
  if (!state.loaded) return SIGNING_IN_TEXT;
  if (state.notice !== null) return state.notice;
  return state.empty ? 'あいているへやはまだありません' : '';
}
