import type { LobbyView, RoomSummary } from './lobbyView';

export type LobbyTabKey = 'mine' | 'friends' | 'open';

export interface LobbyTab {
  tab: LobbyTabKey;
  label: string;
  empty: string;
  rooms: RoomSummary[];
}

const TABS: { tab: LobbyTabKey; key: keyof LobbyView; name: string; empty: string }[] = [
  { tab: 'mine', key: 'myRooms', name: 'あなた', empty: 'はいっているへやはありません' },
  { tab: 'friends', key: 'friendRooms', name: 'ともだち', empty: 'ともだちのへやはありません' },
  { tab: 'open', key: 'openRooms', name: 'あいている', empty: 'あいているへやはまだありません' },
];

export function lobbyTabs(view: LobbyView): LobbyTab[] {
  return TABS.map(({ tab, key, name, empty }) => ({
    tab,
    label: `${name} ${view[key].length}`,
    empty,
    rooms: view[key],
  }));
}

export function defaultTab(tabs: readonly LobbyTab[]): LobbyTabKey {
  return tabs.find((tab) => tab.rooms.length > 0)?.tab ?? 'open';
}
