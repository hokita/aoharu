import { describe, expect, it } from 'vitest';

import { HEIGHT, WIDTH } from '../gameConfig';

describe('game canvas', () => {
  it('is portrait', () => {
    expect(HEIGHT).toBeGreaterThan(WIDTH);
  });

  // 420x912 is the iPhone Air logical-point size. Staying near that ratio is
  // what keeps FIT-mode letterboxing small on other iPhones.
  it('matches an iPhone aspect ratio', () => {
    expect(WIDTH / HEIGHT).toBeCloseTo(0.461, 2);
  });
});
