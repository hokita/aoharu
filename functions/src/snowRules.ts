export const SNOW_COURSE = {
  startSpeed: 10,
  speedGain: 0.12,
  maxSpeed: 24,
  chunkLength: 20,
  rampFirstChunk: 5,
  rampPeriod: 7,
} as const;

export const GRACE_MS = 10_000;
export const BONUS_PER_KICKER = 80;

function furthestDistance(seconds: number): number {
  const { startSpeed, speedGain, maxSpeed } = SNOW_COURSE;
  const toTopSpeed = (maxSpeed - startSpeed) / speedGain;
  const accelerating = Math.min(seconds, toTopSpeed);
  const cruising = Math.max(seconds - toTopSpeed, 0);
  return startSpeed * accelerating + (speedGain * accelerating ** 2) / 2 + maxSpeed * cruising;
}

function mostKickers(distance: number): number {
  const { chunkLength, rampFirstChunk, rampPeriod } = SNOW_COURSE;
  const blocksStarted = Math.floor((distance / chunkLength - rampFirstChunk) / rampPeriod) + 1;
  return Math.max(0, blocksStarted);
}

export function maxSnowScore(elapsedMs: number): number {
  const seconds = (elapsedMs + GRACE_MS) / 1000;
  if (seconds <= 0) return 0;
  const distance = furthestDistance(seconds);
  return Math.floor(distance) + BONUS_PER_KICKER * mostKickers(distance);
}
