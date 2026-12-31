import type { TierSettings } from './quality.ts';

export type BenchFeature = 'shadows' | 'trail' | 'spray' | 'fog' | 'flare' | 'pixelRatio';

export type BenchPass = { name: string; seconds: number; off: BenchFeature | null };

export type PassSettings = TierSettings & { fog: boolean };

const SINGLE_SECONDS = 60;
const AB_SECONDS = 30;
const REDUCED_PIXEL_RATIO = 2 / 3;

const AB_PASSES: [string, BenchFeature | null][] = [
  ['baseline', null],
  ['no shadows', 'shadows'],
  ['no snow trail', 'trail'],
  ['no spray', 'spray'],
  ['no fog', 'fog'],
  ['no sun flare', 'flare'],
  ['pixel ratio ×⅔', 'pixelRatio'],
  ['baseline again', null],
];

export function benchPlan(search: string): BenchPass[] | null {
  const mode = new URLSearchParams(search).get('bench');
  if (mode === '1') return [{ name: 'baseline', seconds: SINGLE_SECONDS, off: null }];
  if (mode === 'ab') return AB_PASSES.map(([name, off]) => ({ name, seconds: AB_SECONDS, off }));
  return null;
}

export function passSettings(
  tier: TierSettings,
  off: BenchFeature | null,
  screenRatio: number,
): PassSettings {
  const settings = { ...tier, fog: true };
  if (off === 'shadows') return { ...settings, shadows: false };
  if (off === 'trail') return { ...settings, trackSeconds: 0 };
  if (off === 'spray') return { ...settings, sprayPool: 0 };
  if (off === 'fog') return { ...settings, fog: false };
  if (off === 'flare') return { ...settings, flare: false };
  if (off === 'pixelRatio')
    return {
      ...settings,
      pixelRatio: Math.min(screenRatio, tier.pixelRatio) * REDUCED_PIXEL_RATIO,
    };
  return settings;
}
