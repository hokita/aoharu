import { describe, expect, it } from 'vitest';
import type { LobbyView, RoomSummary } from '../core/lobbyView';
import { lobbyListStatus, lobbyRows, parseRoomCode } from '../ui/life/lobbyRows';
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
    const rows = lobbyRows(view({ myRooms: [room('MINE22')], openRooms: [room('OPEN33')] }), 6);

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
      6,
    );

    expect(rows.filter((row) => row.kind === 'room').map((row) => row.detail)).toEqual([
      '3/4にん あそびちゅう',
      '1/4にん',
    ]);
  });

  it('shows no more rooms than fit', () => {
    const openRooms = ['A', 'B', 'C', 'D'].map((id) => room(`${id}AAAA2`));

    const rows = lobbyRows(view({ openRooms }), 2);

    expect(rows.filter((row) => row.kind === 'room')).toHaveLength(2);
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
  const quiet = { loaded: true, offline: false, empty: false, notice: null };

  it('says it is connecting until the first list arrives', () => {
    expect(lobbyListStatus({ ...quiet, loaded: false })).toBe(SIGNING_IN_TEXT);
  });

  it('puts a lost connection ahead of everything else', () => {
    expect(lobbyListStatus({ ...quiet, offline: true, notice: 'コードがちがいます' })).toBe(
      'せつぞくできません',
    );
  });

  it('shows the latest notice, then an empty list, then nothing', () => {
    expect(lobbyListStatus({ ...quiet, notice: 'コードがちがいます', empty: true })).toBe(
      'コードがちがいます',
    );
    expect(lobbyListStatus({ ...quiet, empty: true })).toBe('あいているへやはまだありません');
    expect(lobbyListStatus(quiet)).toBe('');
  });
});
