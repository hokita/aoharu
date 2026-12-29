import { MAX_SPEED, SPEED_GAIN, START_SPEED } from './tuning';

export function approach(value: number, target: number, maxDelta: number): number {
  if (Math.abs(target - value) <= maxDelta) return target;
  return value + Math.sign(target - value) * maxDelta;
}

export function speedAt(seconds: number): number {
  return Math.min(START_SPEED + SPEED_GAIN * seconds, MAX_SPEED);
}
