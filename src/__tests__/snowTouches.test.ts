import { describe, expect, it } from 'vitest';

import { type TouchSource, trackTouches } from '../scenes/snowTouches';

type Point = { pageX: number };
type Listener = (event: { touches: ArrayLike<Point>; targetTouches: ArrayLike<Point> }) => void;

function fakeCanvas() {
  const listeners = new Map<string, Listener>();
  const canvas: TouchSource = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
  };
  const points = (xs: number[]) => xs.map((pageX) => ({ pageX }));
  const fire = (type: string, xs: number[], elsewhere: number[] = []) =>
    listeners.get(type)?.({ touches: points([...elsewhere, ...xs]), targetTouches: points(xs) });
  return { canvas, listeners, fire };
}

const half = (pageX: number) => pageX / 2;

describe('trackTouches', () => {
  it('reports every finger on the canvas in game coordinates', () => {
    const { canvas, fire } = fakeCanvas();
    const touches = trackTouches(canvas, half);
    fire('touchstart', [100]);
    fire('touchstart', [100, 700]);
    expect(touches.points()).toEqual([{ x: 50 }, { x: 350 }]);
  });

  it('follows moving fingers and drops lifted ones', () => {
    const { canvas, fire } = fakeCanvas();
    const touches = trackTouches(canvas, half);
    fire('touchstart', [100, 700]);
    fire('touchmove', [120, 700]);
    fire('touchend', [700]);
    expect(touches.points()).toEqual([{ x: 350 }]);
    fire('touchcancel', []);
    expect(touches.points()).toEqual([]);
  });

  it('ignores a finger outside the canvas, also once the canvas finger lifts', () => {
    const { canvas, fire } = fakeCanvas();
    const touches = trackTouches(canvas, half);
    const margin = [900];
    fire('touchstart', [100], margin);
    expect(touches.points()).toEqual([{ x: 50 }]);
    fire('touchend', [], margin);
    expect(touches.points()).toEqual([]);
  });

  it('stops listening and forgets fingers on release', () => {
    const { canvas, listeners, fire } = fakeCanvas();
    const touches = trackTouches(canvas, half);
    fire('touchstart', [100]);
    touches.release();
    expect(listeners.size).toBe(0);
    expect(touches.points()).toEqual([]);
  });
});
