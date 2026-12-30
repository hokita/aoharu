export type Tier = 'low' | 'medium' | 'high';

export type TierSettings = {
  pixelRatio: number;
  shadowMapSize: number;
  flare: boolean;
  shadows: boolean;
  glints: boolean;
};

export const TIERS: Record<Tier, TierSettings> = {
  high: { pixelRatio: 2, shadowMapSize: 2048, flare: true, shadows: true, glints: true },
  medium: { pixelRatio: 1.6, shadowMapSize: 1024, flare: true, shadows: true, glints: false },
  low: { pixelRatio: 1.25, shadowMapSize: 512, flare: false, shadows: false, glints: false },
};

const STEP_DOWN: Record<Tier, Tier> = { high: 'medium', medium: 'low', low: 'low' };

export function initialTier(device: { coarsePointer: boolean }): Tier {
  return device.coarsePointer ? 'medium' : 'high';
}

export function lowerTier(tier: Tier): Tier {
  return STEP_DOWN[tier];
}

export const WARM_UP_SECONDS = 3;

export function watchesFrames({
  physicsReadyAt,
  now,
}: {
  physicsReadyAt: number | null;
  now: number;
}): boolean {
  return physicsReadyAt !== null && now - physicsReadyAt >= WARM_UP_SECONDS;
}
