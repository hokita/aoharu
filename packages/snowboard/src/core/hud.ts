import type { Flip, FlipDirection } from './flip.ts';
import type { AirGrab, GrabKind } from './grab.ts';
import type { PressEnd } from './press.ts';
import type { RailKind } from './railShape.ts';
import type { Phase } from './run.ts';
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

const FLIP_NAMES: Record<FlipDirection, string> = {
  front: 'フロントフリップ',
  back: 'バックフリップ',
};

const CORK_NAMES: Record<FlipDirection, string> = { front: 'コーク', back: 'ロデオ' };

const PRESS_NAMES: Record<PressEnd, string> = { nose: 'ノーズプレス', tail: 'テールプレス' };

function pressName(press: NonNullable<Trick['press']>): string | null {
  if (!press.end) return null;
  const butter = press.halfTurns > 0 ? ` ${press.halfTurns * DEGREES_PER_HALF_TURN} バター` : '';
  return `${PRESS_NAMES[press.end]}${butter}`;
}

const RAIL_NAMES: Record<RailKind, string> = { box: 'ボックス', rail: 'レール' };

type GrindName = { kind: RailKind; slide: boolean; press: PressEnd | null };

function grindName({ kind, slide, press }: GrindName): string {
  const stance = press ? PRESS_NAMES[press] : slide ? 'ボードスライド' : '50-50';
  return `${RAIL_NAMES[kind]} ${stance}`;
}

const FLIP_COUNT_NAMES: Partial<Record<number, string>> = {
  2: 'ダブル',
  3: 'トリプル',
  4: 'クアッド',
};

function airParts({ flip, flips, grab, halfTurns }: Trick): (string | null)[] {
  const spin = halfTurns > 0 ? String(halfTurns * DEGREES_PER_HALF_TURN) : null;
  const grabbed = grab ? GRAB_NAMES[grab] : null;
  if (!flip) return [grabbed, spin];
  const count = FLIP_COUNT_NAMES[flips] ?? null;
  if (spin) return [count, CORK_NAMES[flip], spin, grabbed];
  return [count, FLIP_NAMES[flip], grabbed, spin];
}

export function trickName(trick: Trick): string {
  const parts = [
    trick.switchStance ? 'スイッチ' : null,
    trick.press?.nollie ? 'ノーリー' : null,
    trick.press ? pressName(trick.press) : null,
    trick.grind ? grindName(trick.grind) : null,
    ...airParts(trick),
  ];
  return parts.filter((part) => part !== null).join(' ');
}

export function trickText(trick: Trick | null): string {
  if (!trick) return '';
  const sketchy = trick.sketchy ? 'ギリギリ ' : '';
  return `${sketchy}${trickName(trick)} +${scoreText(trick.points)}`;
}

export function scoreLine(points: number, multiplier: number): string {
  return multiplier > 1 ? `${scoreText(points)} ×${multiplier}` : scoreText(points);
}

type Live = { grab: AirGrab; flip: Flip; grind: GrindName | null; press: PressEnd | null };

export function trickLine(trick: Trick | null, { grab, flip, grind, press }: Live): string {
  if (grind) return grindName(grind);
  if (trick) return trickText(trick);
  if (press) return PRESS_NAMES[press];
  const parts = [
    flip.direction ? FLIP_NAMES[flip.direction] : null,
    grab.kind && grab.holding ? GRAB_NAMES[grab.kind] : null,
  ];
  return parts.filter((part) => part !== null).join(' ');
}

export function brakeLabel(phase: Phase): string {
  return phase === 'air' ? 'GRAB' : 'BRAKE';
}
