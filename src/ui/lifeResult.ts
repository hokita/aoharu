export const MINE_SUFFIX = '（あなた）';

export interface ResultRow {
  rank: number;
  name: string;
  badges: string;
  total: number;
  mine: boolean;
}

export function resultRowText(row: ResultRow, total = row.total): string {
  return `${row.rank}位  ${row.name}${row.badges}  ${total}${row.mine ? MINE_SUFFIX : ''}`;
}

export function countUpTotal(total: number, t: number): number {
  if (!Number.isFinite(t)) return total;
  const at = Math.round(total * Math.min(1, Math.max(0, t)));
  const bounded = total < 0 ? Math.max(total, Math.min(0, at)) : Math.min(total, Math.max(0, at));
  return bounded === 0 ? 0 : bounded;
}
