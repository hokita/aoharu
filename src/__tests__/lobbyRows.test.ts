import { LIFE_GLYPHS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import type { LobbyView, RoomSummary } from '../core/lobbyView';
import {
  CREATING_TEXT,
  lobbyControls,
  lobbyListStatus,
  lobbyRows,
  OFFLINE_TEXT,
  parseRoomCode,
  RECONNECTING_TEXT,
  RETRY_TEXT,
} from '../ui/life/lobbyRows';
import { SIGNING_IN_TEXT } from '../ui/life/lobbySeat';

const room = (id: string, over: Partial<RoomSummary> = {}): RoomSummary => ({
  id,
  phase: 'lobby',
  members: ['x'],
  freeSeats: 3,
  updatedAt: 0,
  ...over,
});

const view = (over: Partial<LobbyView> = {}): LobbyView => ({
  myRooms: [],
  friendRooms: [],
  openRooms: [],
  ...over,
});

describe('lobbyRows', () => {
  it('heads each section that has rooms, in the order mine, friends, open', () => {
    const rows = lobbyRows(view({ myRooms: [room('MINE22')], openRooms: [room('OPEN33')] }));

    expect(rows.map((row) => (row.kind === 'header' ? row.text : row.roomId))).toEqual([
      'あなたのへや',
      'MINE22',
      'あいているへや',
      'OPEN33',
    ]);
  });

  it('says how full a room is, and that a match is under way', () => {
    const rows = lobbyRows(
      view({
        myRooms: [room('MINE22', { phase: 'playing', freeSeats: 1 })],
        friendRooms: [room('PALS44')],
      }),
    );

    expect(rows.filter((row) => row.kind === 'room').map((row) => row.detail)).toEqual([
      '3/4にん あそびちゅう',
      '1/4にん',
    ]);
  });
});

describe('parseRoomCode', () => {
  it('reads a typed code in any case, with spaces around it', () => {
    expect(parseRoomCode(' abc234 ')).toBe('ABC234');
  });

  it('refuses anything that cannot be a room code', () => {
    expect(parseRoomCode('ABC23')).toBeNull();
    expect(parseRoomCode('ABC2301')).toBeNull();
    expect(parseRoomCode('ABCD10')).toBeNull();
  });
});

describe('lobbyListStatus', () => {
  const quiet = { loaded: true, offline: false, empty: false, notice: null, creating: false };

  it('says it is connecting until the first list arrives', () => {
    expect(lobbyListStatus({ ...quiet, loaded: false })).toBe(SIGNING_IN_TEXT);
  });

  it('leaves a lost connection to the offline notice, saying nothing else', () => {
    expect(lobbyListStatus({ ...quiet, offline: true, notice: 'コードがちがいます' })).toBe('');
  });

  it('says a room is being made while the create is pending', () => {
    expect(lobbyListStatus({ ...quiet, creating: true, empty: true })).toBe(CREATING_TEXT);
  });

  it('shows the latest notice, then an empty list, then nothing', () => {
    expect(lobbyListStatus({ ...quiet, notice: 'コードがちがいます', empty: true })).toBe(
      'コードがちがいます',
    );
    expect(lobbyListStatus({ ...quiet, empty: true })).toBe('あいているへやはまだありません');
    expect(lobbyListStatus(quiet)).toBe('');
  });
});

describe('lobbyControls', () => {
  it('keeps create and join live while connecting for the first time and once online', () => {
    const live = { joinLive: true, offlineNotice: null };
    expect(lobbyControls('connecting')).toEqual(live);
    expect(lobbyControls('online')).toEqual(live);
  });

  it('greys out create and join and offers a retry while offline', () => {
    expect(lobbyControls('offline')).toEqual({
      joinLive: false,
      offlineNotice: { text: OFFLINE_TEXT, retry: RETRY_TEXT, retryLive: true },
    });
  });

  it('keeps create and join grey and the retry dead while a retry is pending', () => {
    expect(lobbyControls('reconnecting')).toEqual({
      joinLive: false,
      offlineNotice: { text: RECONNECTING_TEXT, retry: RETRY_TEXT, retryLive: false },
    });
  });
});

describe('offline notice copy', () => {
  it('has every glyph preloaded', () => {
    const missing = [...(OFFLINE_TEXT + RECONNECTING_TEXT + RETRY_TEXT)].filter(
      (char) => !LIFE_GLYPHS.includes(char),
    );
    expect(missing).toEqual([]);
  });
});
