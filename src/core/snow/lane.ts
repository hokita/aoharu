import { mixSeed, seeded } from './random';
import { LANE_FREQ_MAX, LANE_FREQ_MIN, LANE_SWING } from './tuning';

export function laneCentre(seed: number, index: number): number {
  const next = seeded(mixSeed(seed, -1));
  const phase = next() * Math.PI * 2;
  const freq = LANE_FREQ_MIN + next() * (LANE_FREQ_MAX - LANE_FREQ_MIN);
  return LANE_SWING * Math.sin(phase + index * freq);
}
