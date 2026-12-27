export interface SeatView {
  identified: boolean;
  offline: boolean;
  stale: boolean;
  holder: string | null;
  mine: boolean;
}

export function seatTappable(view: SeatView): boolean {
  if (!view.identified || view.offline || view.stale) return false;
  return view.holder === null || view.mine;
}

export const SIGNING_IN_TEXT = 'せつぞく中…';

export interface LobbyStatusView {
  identified: boolean;
  offline: boolean;
  stale: boolean;
}

export function lobbyStatus(view: LobbyStatusView): string {
  if (view.offline) return 'せつぞくできません';
  if (!view.identified) return SIGNING_IN_TEXT;
  if (view.stale) return 'まえのゲームをリセットしてください';
  return '';
}
