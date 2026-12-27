import { vi } from 'vitest';

import { Board } from '../../ui/life/board/board';
import { FakeSprite } from './fakeFxScene';

export function fakeBoard(seatOf: (player: number) => number) {
  const layer = () => ({ removeAll: vi.fn(), add: vi.fn() });
  const chip = new FakeSprite();
  const painter = {
    add: {
      image: () => Object.assign(chip, { setDisplaySize: () => chip, setTint: () => chip }),
      text: () => ({ setOrigin: () => chip }),
    },
    backdrop: () => chip,
  };
  const tokens = Array.from({ length: 4 }, () => new FakeSprite());
  const ring = new FakeSprite().setVisible(false);
  const ambience = { show: () => {} };
  return new Board({ backdrop: layer(), tiles: layer(), tokens, ring, ambience }, painter, seatOf);
}
