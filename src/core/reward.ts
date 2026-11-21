export const REWARD_SCORE = 50;

export function earnsReward(score: number): boolean {
  return score >= REWARD_SCORE;
}

export const SUPER_REWARD_SCORE = 80;

export function rewardTextureFor(score: number): 'reward' | 'reward80' | null {
  if (score >= SUPER_REWARD_SCORE) return 'reward80';
  if (score >= REWARD_SCORE) return 'reward';
  return null;
}

export function availableRewardTexture(
  preferred: string,
  exists: (key: string) => boolean,
): string | null {
  return [preferred, 'reward', 'reward80'].find(exists) ?? null;
}
