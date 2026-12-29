import { describe, expect, it } from 'vitest';

import { bindSnowKeys, type KeyRegistrar } from '../scenes/snowKeys';

function fakeKeyboard() {
  const captured: number[] = [];
  const keys = new Map<number, { isDown: boolean; down: (() => void)[] }>();
  const keyboard: KeyRegistrar = {
    addKey(code, enableCapture) {
      if (enableCapture) captured.push(code);
      const down: (() => void)[] = [];
      const key = { isDown: false, down };
      keys.set(code, key);
      return {
        get isDown() {
          return key.isDown;
        },
        on(_event, listener) {
          key.down.push(listener);
        },
      };
    },
  };
  return { keyboard, captured, keys };
}

describe('bindSnowKeys', () => {
  it('captures no key, so text fields elsewhere still receive A, D, Space and the arrows', () => {
    const { keyboard, captured } = fakeKeyboard();
    bindSnowKeys(keyboard, () => undefined);
    expect(captured).toEqual([]);
  });

  it('reads the arrows and A/D for steering', () => {
    const { keyboard, keys } = fakeKeyboard();
    const held = bindSnowKeys(keyboard, () => undefined);
    const hold = (code: number, down: boolean) => {
      const key = keys.get(code);
      if (key !== undefined) key.isDown = down;
    };
    hold(65, true);
    expect(held()).toEqual({ left: true, right: false });
    hold(65, false);
    hold(39, true);
    expect(held()).toEqual({ left: false, right: true });
  });

  it('calls back on Space', () => {
    const { keyboard, keys } = fakeKeyboard();
    let presses = 0;
    bindSnowKeys(keyboard, () => {
      presses += 1;
    });
    for (const listener of keys.get(32)?.down ?? []) listener();
    expect(presses).toBe(1);
  });
});
