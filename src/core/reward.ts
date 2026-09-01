/** Pipes cleared in one run before the thank-you picture is unlocked. */
export const REWARD_SCORE = 50;

/** True when a single run earned the reward picture. */
export function earnsReward(score: number): boolean {
  return score >= REWARD_SCORE;
}

/** Pipes cleared in one run before the second, rarer picture is unlocked. */
export const SUPER_REWARD_SCORE = 80;

/** The texture key of the picture a run earned, or null below the first tier. */
export function rewardTextureFor(score: number): 'reward' | 'reward80' | null {
  if (score >= SUPER_REWARD_SCORE) return 'reward80';
  if (score >= REWARD_SCORE) return 'reward';
  return null;
}

/**
 * The picture the overlay should actually show: the preferred one when it
 * loaded, otherwise whichever reward picture did — a wrong picture beats a
 * blank overlay or a missing-texture checkerboard.
 */
export function availableRewardTexture(
  preferred: string,
  exists: (key: string) => boolean,
): string | null {
  return [preferred, 'reward', 'reward80'].find(exists) ?? null;
}
