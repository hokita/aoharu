import type { Trick } from './spin.ts';

const KMH_PER_MS = 3.6;
const GROUPED = new Intl.NumberFormat('en-US');

export function speedText(speed: number): string {
  return String(Math.round(speed * KMH_PER_MS));
}

export function scoreText(score: number): string {
  return GROUPED.format(score);
}

const DEGREES_PER_HALF_TURN = 180;

export function trickText(trick: Trick | null): string {
  if (!trick) return '';
  const rotation = `${trick.halfTurns * DEGREES_PER_HALF_TURN} +${scoreText(trick.points)}`;
  return trick.switchStance ? `スイッチ ${rotation}` : rotation;
}
