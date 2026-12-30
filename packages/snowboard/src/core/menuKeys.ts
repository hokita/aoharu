export type MenuAction = 'pause' | 'restart' | 'mute';

const ACTIONS: Record<string, MenuAction> = {
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function menuKey(code: string): MenuAction | null {
  return ACTIONS[code] ?? null;
}

export type KeyTarget = { tag: string; tabIndex: number };

const CONTROL_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA']);
const PRESS_KEYS = new Set(['Space', 'Enter']);

export function keyReachesRide(code: string, target: KeyTarget | null): boolean {
  const pressesControl = target !== null && target.tabIndex >= 0 && CONTROL_TAGS.has(target.tag);
  return !(pressesControl && PRESS_KEYS.has(code));
}
