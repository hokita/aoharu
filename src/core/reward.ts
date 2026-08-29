/** Pipes cleared in one run before the thank-you picture is unlocked. */
export const REWARD_SCORE = 50;

/** True when a single run earned the reward picture. */
export function earnsReward(score: number): boolean {
  return score >= REWARD_SCORE;
}
