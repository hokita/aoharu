export interface HitArea {
  setInteractive(config: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
}

export function setHitLive(hit: HitArea, live: boolean): void {
  if (live) hit.setInteractive({ useHandCursor: true });
  else hit.disableInteractive();
}

export const TAP_SLOP = 8;

interface Point {
  x: number;
  y: number;
}

interface TapTarget {
  on(event: 'pointerdown' | 'pointerup', handler: (pointer: Point) => void): unknown;
}

export function bindTap(target: TapTarget, handler: () => void): void {
  let pressedAt: Point | null = null;
  target.on('pointerdown', (pointer) => {
    pressedAt = { x: pointer.x, y: pointer.y };
  });
  target.on('pointerup', (pointer) => {
    const from = pressedAt;
    pressedAt = null;
    if (from !== null && Math.hypot(pointer.x - from.x, pointer.y - from.y) < TAP_SLOP) handler();
  });
}
