import type { Vec3 } from './vec';

export interface Puff {
  offset: Vec3;
  scale: number;
}

export const BREATH_EVERY_MS = 2500;
export const CRASH_SHAKE_MS = 200;
export const BREATH_PUFFS = 3;
const PUFF_GAP_MS = 150;
const PUFF_LIFE_MS = 900;
const SHAKE_AMPLITUDE = 0.12;
const NO_SHAKE: Vec3 = [0, 0, 0];

function puffAt(ageMs: number, index: number): Puff | null {
  if (ageMs < 0 || ageMs >= PUFF_LIFE_MS) return null;
  const k = ageMs / PUFF_LIFE_MS;
  const drift = 0.1 + k * 0.22 + index * 0.03;
  return {
    offset: [drift, k * 0.03, drift * 0.3],
    scale: (0.02 + k * 0.04) * Math.min(1, (1 - k) * 4),
  };
}

export function breathPuffs(tMs: number, show: boolean): Puff[] {
  if (!show) return [];
  const cycle = tMs % BREATH_EVERY_MS;
  return Array.from({ length: BREATH_PUFFS }, (_, i) => puffAt(cycle - i * PUFF_GAP_MS, i)).filter(
    (puff): puff is Puff => puff !== null,
  );
}

export function crashShake(crashMs: number | null, still: boolean): Vec3 {
  if (still || crashMs === null || crashMs < 0 || crashMs >= CRASH_SHAKE_MS) return NO_SHAKE;
  const fade = 1 - crashMs / CRASH_SHAKE_MS;
  const amplitude = SHAKE_AMPLITUDE * fade;
  return [Math.sin(crashMs * 0.11) * amplitude, Math.sin(crashMs * 0.17 + 1) * amplitude, 0];
}
