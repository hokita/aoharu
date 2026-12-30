export type MenuAction = 'pause' | 'restart';

const ACTIONS: Record<string, MenuAction> = { Escape: 'pause', KeyP: 'pause', KeyR: 'restart' };

export function menuKey(code: string): MenuAction | null {
  return ACTIONS[code] ?? null;
}
