import { describe, expect, it } from 'vitest';

import { earnsReward, REWARD_SCORE } from '../core/reward';

describe('earnsReward', () => {
  it('rewards fifty pipes', () => {
    expect(REWARD_SCORE).toBe(50);
  });

  it('withholds the reward below the threshold', () => {
    expect(earnsReward(0)).toBe(false);
    expect(earnsReward(REWARD_SCORE - 1)).toBe(false);
  });

  it('grants it at the threshold and above', () => {
    expect(earnsReward(REWARD_SCORE)).toBe(true);
    expect(earnsReward(REWARD_SCORE + 10)).toBe(true);
  });
});
