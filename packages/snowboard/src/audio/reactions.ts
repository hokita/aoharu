import { TOP_SPEED } from '../core/ride.ts';
import type { Phase } from '../core/run.ts';
import type { Layer } from './arrangement.ts';

export const OPEN_CUTOFF = 20000;
const AIR_CUTOFF = 1200;
const FALLEN_CUTOFF = 500;
const PAUSED_CUTOFF = 800;
const FALLEN_LEVEL = 0.3;
const PAUSED_LEVEL = 0.25;
const CALM_GAIN = 0.4;
const ENERGY_STEPS = 20;

export type MusicInput = { phase: Phase; speed: number; paused: boolean };
export type MixTargets = { layers: Record<Layer, number>; cutoff: number; level: number };

function layerGains(speed: number): Record<Layer, number> {
  const energy =
    Math.round(Math.min(1, Math.max(0, speed / TOP_SPEED)) * ENERGY_STEPS) / ENERGY_STEPS;
  const busy = CALM_GAIN + (1 - CALM_GAIN) * energy;
  return { kit: 1, hats: busy, bass: 1, pad: 1, arp: busy, lead: 1, fx: 1 };
}

function cutoffFor({ phase, paused }: MusicInput): number {
  if (paused) return PAUSED_CUTOFF;
  if (phase === 'fallen') return FALLEN_CUTOFF;
  if (phase === 'air') return AIR_CUTOFF;
  return OPEN_CUTOFF;
}

function levelFor({ phase, paused }: MusicInput): number {
  if (paused) return PAUSED_LEVEL;
  if (phase === 'fallen') return FALLEN_LEVEL;
  return 1;
}

export function mixTargets(input: MusicInput): MixTargets {
  return { layers: layerGains(input.speed), cutoff: cutoffFor(input), level: levelFor(input) };
}
