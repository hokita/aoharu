import { describe, expect, it } from 'vitest';
import { defaultTab, lobbyTabs } from '../core/lobbyTabs';
import type { LobbyView, RoomSummary } from '../core/lobbyView';

const room = (id: string): RoomSummary => ({
  id,
  phase: 'lobby',
  members: ['x'],
  freeSeats: 3,
  updatedAt: 0,
});

const view = (over: Partial<LobbyView> = {}): LobbyView => ({
  myRooms: [],
  friendRooms: [],
  openRooms: [],
  ...over,
});

describe('lobbyTabs', () => {
  it('offers mine, friends and open, each labelled with its count', () => {
    const tabs = lobbyTabs(
      view({ myRooms: [room('MINE22')], openRooms: [room('OPEN33'), room('OPEN44')] }),
    );

    expect(tabs.map(({ tab, label }) => [tab, label])).toEqual([
      ['mine', 'あなた 1'],
      ['friends', 'ともだち 0'],
      ['open', 'あいている 2'],
    ]);
    expect(tabs[2].rooms.map((entry) => entry.id)).toEqual(['OPEN33', 'OPEN44']);
  });

  it('says what an empty tab would hold', () => {
    expect(lobbyTabs(view()).map((tab) => tab.empty)).toEqual([
      'はいっているへやはありません',
      'ともだちのへやはありません',
      'あいているへやはまだありません',
    ]);
  });
});

describe('defaultTab', () => {
  it('opens the first tab that has rooms', () => {
    expect(
      defaultTab(lobbyTabs(view({ friendRooms: [room('PALS44')], openRooms: [room('OPEN33')] }))),
    ).toBe('friends');
  });

  it('opens the open rooms when no tab has any', () => {
    expect(defaultTab(lobbyTabs(view()))).toBe('open');
  });
});
