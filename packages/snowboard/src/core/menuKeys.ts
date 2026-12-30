export type MenuAction = 'pause' | 'restart';

const ACTIONS: Record<string, MenuAction> = { Escape: 'pause', KeyP: 'pause', KeyR: 'restart' };

export function menuKey(code: string): MenuAction | null {
  return ACTIONS[code] ?? null;
}

const CONTROL_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA']);

export function keyReachesRide(targetTag: string | null): boolean {
  return targetTag === null || !CONTROL_TAGS.has(targetTag);
}
