const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;

interface TouchList {
  targetTouches: ArrayLike<{ pageX: number }>;
}

export interface TouchSource {
  addEventListener(
    type: string,
    listener: (event: TouchList) => void,
    options?: { passive: boolean },
  ): void;
  removeEventListener(type: string, listener: (event: TouchList) => void): void;
}

export function trackTouches(
  source: TouchSource,
  toGameX: (pageX: number) => number,
): { points(): { x: number }[]; release(): void } {
  let points: { x: number }[] = [];
  const update = (event: TouchList) => {
    points = Array.from(event.targetTouches, (touch) => ({ x: toGameX(touch.pageX) }));
  };
  for (const type of TOUCH_EVENTS) source.addEventListener(type, update, { passive: true });
  return {
    points: () => points,
    release() {
      for (const type of TOUCH_EVENTS) source.removeEventListener(type, update);
      points = [];
    },
  };
}
