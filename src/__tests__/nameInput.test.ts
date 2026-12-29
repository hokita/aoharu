import { describe, expect, it, vi } from 'vitest';

import {
  blockKeysOutside,
  PRESS_EVENTS,
  promptLayoutCss,
  RELEASE_EVENTS,
  swallowGameInput,
} from '../ui/nameInput';

interface KeyDetail {
  code?: string;
  repeat?: boolean;
  target?: unknown;
}

type Handler = (
  event: KeyDetail & { stopPropagation: () => void; preventDefault: () => void },
) => void;

function fakeTarget() {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    addEventListener(type: string, handler: Handler) {
      handlers[type] = handler;
    },
    fire(type: string, code?: string, detail: KeyDetail = {}) {
      const event = { stopPropagation: vi.fn(), preventDefault: vi.fn(), code, ...detail };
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

describe('promptLayoutCss', () => {
  const ROOMY = { panel: 'padding:24px;gap:16px' };

  it('centres the prompt at its usual size unless told otherwise', () => {
    expect(promptLayoutCss(undefined, 568)).toEqual({ overlay: 'align-items:center', ...ROOMY });
    expect(promptLayoutCss('center', 912)).toEqual({ overlay: 'align-items:center', ...ROOMY });
  });

  it('puts the prompt at the top, below the safe area, on a screen 640 px tall or more', () => {
    expect(promptLayoutCss('top', 640)).toEqual({
      overlay: 'align-items:flex-start;padding-top:calc(env(safe-area-inset-top, 0px) + 24px)',
      ...ROOMY,
    });
  });

  it('tightens the top prompt on a shorter screen, so it ends above the result heading', () => {
    expect(promptLayoutCss('top', 639)).toEqual({
      overlay: 'align-items:flex-start;padding-top:calc(env(safe-area-inset-top, 0px) + 8px)',
      panel: 'padding:12px;gap:8px',
    });
  });
});

describe('swallowGameInput with a key held from the game', () => {
  it('stops its repeats but lets its release through, so the game sees the key go up', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    expect(target.fire('keydown', 'ArrowLeft', { repeat: true })).toBe(true);
    expect(target.fire('keydown', 'ArrowLeft', { repeat: true })).toBe(true);
    expect(target.fire('keyup', 'ArrowLeft')).toBe(false);
  });

  it('still swallows the release of a key that was pressed in the overlay and then repeated', () => {
    const target = fakeTarget();
    swallowGameInput(target);

    target.fire('keydown', 'KeyA');
    target.fire('keydown', 'KeyA', { repeat: true });

    expect(target.fire('keyup', 'KeyA')).toBe(true);
  });
});

describe('blockKeysOutside', () => {
  function fakeWindow() {
    const listeners: { type: string; handler: Handler; capture: boolean }[] = [];
    return {
      listeners,
      addEventListener(type: string, handler: Handler, capture: boolean) {
        listeners.push({ type, handler, capture });
      },
      removeEventListener(type: string, handler: Handler) {
        const at = listeners.findIndex((l) => l.type === type && l.handler === handler);
        if (at >= 0) listeners.splice(at, 1);
      },
      fire(type: string, code: string, target: unknown) {
        const event = { stopPropagation: vi.fn(), preventDefault: vi.fn(), code, target };
        for (const listener of listeners.filter((l) => l.type === type)) listener.handler(event);
        return event.stopPropagation.mock.calls.length > 0;
      },
    };
  }
  const inside = { name: 'input' };
  const outside = { name: 'body' };
  const overlay = { ...fakeTarget(), contains: (node: unknown) => node === inside };

  it('stops a key pressed while focus is outside the prompt, before the game hears it', () => {
    const win = fakeWindow();
    blockKeysOutside(overlay, win, swallowGameInput(overlay));

    expect(win.listeners.map((l) => l.capture)).toEqual([true, true]);
    expect(win.fire('keydown', 'Space', outside)).toBe(true);
    expect(win.fire('keyup', 'Space', outside)).toBe(true);
  });

  it('leaves keys inside the prompt to the prompt, so its own Enter handler still runs', () => {
    const win = fakeWindow();
    blockKeysOutside(overlay, win, swallowGameInput(overlay));

    expect(win.fire('keydown', 'Enter', inside)).toBe(false);
  });

  it('lets through the release, outside the prompt, of a key held since before it opened', () => {
    const win = fakeWindow();
    blockKeysOutside(overlay, win, swallowGameInput(overlay));

    expect(win.fire('keyup', 'ArrowLeft', outside)).toBe(false);
  });

  it('stops listening when the prompt closes', () => {
    const win = fakeWindow();
    const release = blockKeysOutside(overlay, win, swallowGameInput(overlay));

    release();

    expect(win.listeners).toEqual([]);
  });

  it('stops the repeats of a key held since before the prompt opened, and lets its release out', () => {
    const win = fakeWindow();
    blockKeysOutside(overlay, win, swallowGameInput(overlay));

    overlay.fire('keydown', 'ArrowLeft', { repeat: true });

    expect(win.fire('keyup', 'ArrowLeft', outside)).toBe(false);
  });
});
