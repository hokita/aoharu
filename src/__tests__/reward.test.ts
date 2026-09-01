import { describe, expect, it } from 'vitest';

import { earnsReward, REWARD_SCORE, rewardTextureFor, SUPER_REWARD_SCORE } from '../core/reward';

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

describe('rewardTextureFor', () => {
  it('raises the second picture at eighty pipes', () => {
    expect(SUPER_REWARD_SCORE).toBe(80);
  });

  it('offers no picture below the first threshold', () => {
    expect(rewardTextureFor(0)).toBeNull();
    expect(rewardTextureFor(REWARD_SCORE - 1)).toBeNull();
  });

  it('picks the first picture between the thresholds', () => {
    expect(rewardTextureFor(REWARD_SCORE)).toBe('reward');
    expect(rewardTextureFor(SUPER_REWARD_SCORE - 1)).toBe('reward');
  });

  it('picks the second picture at eighty and above', () => {
    expect(rewardTextureFor(SUPER_REWARD_SCORE)).toBe('reward80');
    expect(rewardTextureFor(SUPER_REWARD_SCORE + 10)).toBe('reward80');
  });
});
