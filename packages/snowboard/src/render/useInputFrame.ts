import { useEffect, useRef } from 'react';

import type { InputFrame } from '../core/input.ts';
import { type KeyTarget, keyReachesRide } from '../core/menuKeys.ts';

type TouchState = {
  stick: number | null;
  lift: number | null;
  jumpHeld: boolean;
  brakeHeld: boolean;
};

export type InputSource = {
  frame: () => InputFrame;
  takeStart: () => boolean;
  touch: TouchState;
  pressStart: () => void;
};

const START_KEYS = ['Space', 'Enter'];
const keyTarget = (event: KeyboardEvent): KeyTarget | null =>
  event.target instanceof HTMLElement
    ? { tag: event.target.tagName, tabIndex: event.target.tabIndex }
    : null;

export function useInputFrame(): InputSource {
  const keys = useRef(new Set<string>());
  const touch = useRef<TouchState>({
    stick: null,
    lift: null,
    jumpHeld: false,
    brakeHeld: false,
  });
  const start = useRef(false);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (!keyReachesRide(event.code, keyTarget(event))) return;
      keys.current.add(event.code);
      if (START_KEYS.includes(event.code)) start.current = true;
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    const blur = () => {
      keys.current.clear();
      Object.assign(touch.current, { stick: null, lift: null, jumpHeld: false, brakeHeld: false });
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const source = useRef<InputSource>({
    frame: () => ({ keys: keys.current, ...touch.current }),
    takeStart: () => {
      const pressed = start.current;
      start.current = false;
      return pressed;
    },
    touch: touch.current,
    pressStart: () => {
      start.current = true;
    },
  });
  return source.current;
}
