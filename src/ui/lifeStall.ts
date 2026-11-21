export const STALL_MS = 10_000;

export interface TableState {
  quietFor: number;
  animating: boolean;
  queued: number;
  halted: boolean;
  waitingOnOther: boolean;
}

export function tableStalled(table: TableState): boolean {
  if (table.halted) return false;
  if (table.animating || table.queued > 0) return false;
  if (!table.waitingOnOther) return false;

  return table.quietFor >= STALL_MS;
}
