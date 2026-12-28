import { SEAT_COUNT } from '@aoharu/life-core';
import type { RoomSummary } from '../../core/lobbyView';
import type { LobbyPhase } from './lobbyConnection';
import { SIGNING_IN_TEXT } from './lobbySeat';

const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function roomDetail(room: RoomSummary): string {
  const count = `${SEAT_COUNT - room.freeSeats}/${SEAT_COUNT}にん`;
  return room.phase === 'playing' ? `${count} あそびちゅう` : count;
}

export function parseRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return ROOM_CODE.test(code) ? code : null;
}

export interface LobbyListState {
  loaded: boolean;
  offline: boolean;
  empty: string | null;
  notice: string | null;
  creating: boolean;
}

export const CREATING_TEXT = 'へやをつくっています…';

export function lobbyListStatus(state: LobbyListState): string {
  if (state.offline) return '';
  if (!state.loaded) return SIGNING_IN_TEXT;
  if (state.creating) return CREATING_TEXT;
  if (state.notice !== null) return state.notice;
  return state.empty ?? '';
}

export const OFFLINE_TEXT = 'せつぞくできません';
export const RECONNECTING_TEXT = 'つなぎなおしています…';
export const RETRY_TEXT = 'つなぎなおす';

export interface OfflineNoticeView {
  text: string;
  retry: string;
  retryLive: boolean;
}

export interface LobbyControls {
  joinLive: boolean;
  offlineNotice: OfflineNoticeView | null;
}

export function lobbyControls(phase: LobbyPhase): LobbyControls {
  if (phase === 'offline') {
    return {
      joinLive: false,
      offlineNotice: { text: OFFLINE_TEXT, retry: RETRY_TEXT, retryLive: true },
    };
  }
  if (phase === 'reconnecting') {
    return {
      joinLive: false,
      offlineNotice: { text: RECONNECTING_TEXT, retry: RETRY_TEXT, retryLive: false },
    };
  }
  return { joinLive: true, offlineNotice: null };
}
