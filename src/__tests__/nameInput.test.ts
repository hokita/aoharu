import { describe, expect, it, vi } from 'vitest';

import { GAME_INPUT_EVENTS, swallowGameInput } from '../ui/nameInput';

/** A stand-in for the overlay element: records what was wired to it. */
function fakeTarget() {
  const handlers: Record<string, (event: { stopPropagation: () => void }) => void> = {};
  return {
    handlers,
    addEventListener(type: string, handler: (event: { stopPropagation: () => void }) => void) {
      handlers[type] = handler;
    },
  };
}

describe('swallowGameInput', () => {
  // Phaser attaches mousedown/mouseup and touchstart/touchend/touchcancel to
  // *window*, and its handlers process an event precisely when the target is
  // not the canvas — so an untouched press on the modal is fed to the scene
  // underneath as if it were a tap on the game.
  it('stops every event Phaser listens for on the window', () => {
    expect([...GAME_INPUT_EVENTS].sort()).toEqual(
      ['mousedown', 'mouseup', 'touchcancel', 'touchend', 'touchstart'].sort(),
    );
  });

  it('wires one handler per event', () => {
    const target = fakeTarget();

    swallowGameInput(target);

    expect(Object.keys(target.handlers).sort()).toEqual([...GAME_INPUT_EVENTS].sort());
  });

  // stopPropagation, not preventDefault: the press must still reach the button
  // it landed on — it just must not carry on up to window.
  it('stops the event from reaching the window without cancelling it', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    for (const type of GAME_INPUT_EVENTS) {
      const event = { stopPropagation: vi.fn(), preventDefault: vi.fn() };

      target.handlers[type](event);

      expect(event.stopPropagation).toHaveBeenCalledTimes(1);
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
  });
});
