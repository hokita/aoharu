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
