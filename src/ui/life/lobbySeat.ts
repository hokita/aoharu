export interface SeatView {
  identified: boolean;
  offline: boolean;
  stale: boolean;
  permitted: boolean;
}

export function seatTappable(view: SeatView): boolean {
  return view.identified && !view.offline && !view.stale && view.permitted;
}

export const SIGNING_IN_TEXT = 'せつぞく中…';

export interface LobbyStatusView {
  identified: boolean;
  offline: boolean;
  stale: boolean;
  missing: boolean;
}

export function lobbyStatus(view: LobbyStatusView): string {
  if (view.offline) return 'せつぞくできません';
  if (!view.identified) return SIGNING_IN_TEXT;
  if (view.missing) return 'へやがみつかりません';
  if (view.stale) return 'まえのゲームをリセットしてください';
  return '';
}
