import { describe, expect, it, vi } from 'vitest';

import { PRESS_EVENTS, RELEASE_EVENTS, swallowGameInput } from '../ui/nameInput';

type Handler = (event: { stopPropagation: () => void }) => void;

/** A stand-in for the overlay element: records what was wired to it. */
function fakeTarget() {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    addEventListener(type: string, handler: Handler) {
      handlers[type] = handler;
    },
    fire(type: string) {
      const event = { stopPropagation: vi.fn() };
      handlers[type](event);
      return event.stopPropagation.mock.calls.length > 0;
    },
  };
}

describe('swallowGameInput', () => {
  // Phaser attaches these to *window*, and its handlers process an event
  // precisely when the target is not the canvas — so an untouched press on the
  // modal is fed to the scene underneath as a tap on the game.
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

  // The press that opened the modal landed on the canvas — the scene mounts
  // the prompt from inside its own pointerdown — so its release arrives after
  // the overlay exists and retargets to it. Swallowing that one would leave
  // Phaser's pointer held down with no release ever coming: a seat row stuck
  // mid-press, and a stale held pointer carried into the next scene.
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
