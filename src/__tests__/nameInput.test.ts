import { describe, expect, it, vi } from 'vitest';

import {
  PRESS_EVENTS,
  promptPlacementCss,
  RELEASE_EVENTS,
  swallowGameInput,
} from '../ui/nameInput';

type Handler = (event: { stopPropagation: () => void; code?: string }) => void;

function fakeTarget() {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    addEventListener(type: string, handler: Handler) {
      handlers[type] = handler;
    },
    fire(type: string, code?: string) {
      const event = { stopPropagation: vi.fn(), code };
      handlers[type](event);
      return event.stopPropagation.mock.calls.length > 0;
    },
  };
}

describe('swallowGameInput', () => {
  it('covers every event Phaser listens for on the window', () => {
    expect([...PRESS_EVENTS, ...RELEASE_EVENTS].sort()).toEqual(
      ['mousedown', 'mouseup', 'touchcancel', 'touchend', 'touchstart'].sort(),
    );
  });

  it('stops every press', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    for (const type of PRESS_EVENTS) expect(target.fire(type)).toBe(true);
  });

  it('lets through a release whose press it never saw', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    for (const type of RELEASE_EVENTS) expect(target.fire(type)).toBe(false);
  });

  it('stops the release that follows its own press', () => {
    for (const release of RELEASE_EVENTS) {
      const target = fakeTarget();
      swallowGameInput(target);

      target.fire('mousedown');

      expect(target.fire(release)).toBe(true);
    }
  });

  it('goes back to letting releases through once its own press is spent', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    target.fire('mousedown');
    target.fire('mouseup');

    expect(target.fire('mouseup')).toBe(false);
  });
});

describe('swallowGameInput for keys', () => {
  it('stops a key pressed in the overlay, so Space in a name does not reach the game', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    expect(target.fire('keydown', 'Space')).toBe(true);
    expect(target.fire('keyup', 'Space')).toBe(true);
  });

  it('lets through the release of a key the game saw go down before the overlay opened', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    expect(target.fire('keyup', 'ArrowLeft')).toBe(false);
  });

  it('pairs releases with presses key by key', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    target.fire('keydown', 'Space');

    expect(target.fire('keyup', 'ArrowLeft')).toBe(false);
    expect(target.fire('keyup', 'Space')).toBe(true);
    expect(target.fire('keyup', 'Space')).toBe(false);
  });
});

describe('promptPlacementCss', () => {
  it('centres the prompt unless told otherwise', () => {
    expect(promptPlacementCss(undefined)).toBe('align-items:center');
    expect(promptPlacementCss('center')).toBe('align-items:center');
  });

  it('puts the prompt at the top, below the safe area, so it leaves the lower half free', () => {
    expect(promptPlacementCss('top')).toBe(
      'align-items:flex-start;padding-top:calc(env(safe-area-inset-top, 0px) + 24px)',
    );
  });
});
