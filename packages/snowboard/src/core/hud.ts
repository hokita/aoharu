import type { AirGrab, GrabKind } from './grab.ts';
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

const GRAB_NAMES: Record<GrabKind, string> = {
  indy: 'インディ',
  melon: 'メロン',
  nose: 'ノーズ',
  tail: 'テール',
};

export function trickText(trick: Trick | null): string {
  if (!trick) return '';
  const parts = [
    trick.switchStance ? 'スイッチ' : null,
    trick.grab ? GRAB_NAMES[trick.grab] : null,
    trick.halfTurns > 0 ? String(trick.halfTurns * DEGREES_PER_HALF_TURN) : null,
    `+${scoreText(trick.points)}`,
  ];
  return parts.filter((part) => part !== null).join(' ');
}

export function trickLine(trick: Trick | null, grab: AirGrab): string {
  if (trick) return trickText(trick);
  return grab.kind && grab.holding ? GRAB_NAMES[grab.kind] : '';
}
