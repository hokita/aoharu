export type Tier = 'low' | 'medium' | 'high';

export type TierSettings = {
  pixelRatio: number;
  shadowMapSize: number;
  flare: boolean;
  shadows: boolean;
  glints: boolean;
  sprayPool: number;
  sprayShare: number;
  plume: boolean;
  trackSeconds: number;
  textureCap: number;
};

export const TIERS: Record<Tier, TierSettings> = {
  high: {
    pixelRatio: 2,
    shadowMapSize: 2048,
    flare: true,
    shadows: true,
    glints: true,
    sprayPool: 800,
    sprayShare: 1,
    plume: true,
    trackSeconds: 8,
    textureCap: Number.POSITIVE_INFINITY,
  },
  medium: {
    pixelRatio: 1.6,
    shadowMapSize: 1024,
    flare: true,
    shadows: true,
    glints: false,
    sprayPool: 400,
    sprayShare: 0.8,
    plume: true,
    trackSeconds: 8,
    textureCap: Number.POSITIVE_INFINITY,
  },
  low: {
    pixelRatio: 1.25,
    shadowMapSize: 512,
    flare: false,
    shadows: false,
    glints: false,
    sprayPool: 150,
    sprayShare: 0.5,
    plume: false,
    trackSeconds: 4,
    textureCap: 1024,
  },
};

export const TIER_NAMES: readonly Tier[] = ['low', 'medium', 'high'];

const STEP_DOWN: Record<Tier, Tier> = { high: 'medium', medium: 'low', low: 'low' };
const STEP_UP: Record<Tier, Tier> = { low: 'medium', medium: 'high', high: 'high' };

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

const WINDOW_SECONDS = 0.5;
const STALL_FRAME_SECONDS = 0.25;
const LOW_FPS = 55;
const HIGH_FPS = 58;
const DROP_AFTER_SECONDS = 2;
const RAISE_AFTER_SECONDS = 10;
const TRIAL_SECONDS = 2;
const DROP_GAIN = 1.1;

type DropTrial = { from: Tier; fps: number; frames: number; seconds: number };

export type TierWatch = {
  tier: Tier;
  ceiling: Tier;
  raised: boolean;
  stalled: boolean;
  trial: DropTrial | null;
  capped: boolean;
  frames: number;
  seconds: number;
  below: number;
  above: number;
};

export function startTierWatch(tier: Tier): TierWatch {
  return {
    tier,
    ceiling: tier,
    raised: false,
    stalled: false,
    trial: null,
    capped: false,
    frames: 0,
    seconds: 0,
    below: 0,
    above: 0,
  };
}

const counted = { frames: 0, seconds: 0, below: 0, above: 0 };

export function restartTierWatch(watch: TierWatch): TierWatch {
  return { ...watch, ...counted, raised: false };
}

function judgeWindow(watch: TierWatch): TierWatch {
  const fps = watch.frames / watch.seconds;
  const below = fps < LOW_FPS ? watch.below + watch.seconds : 0;
  const above = fps > HIGH_FPS ? watch.above + watch.seconds : 0;
  const mayDrop = !watch.capped && watch.trial === null && watch.tier !== 'low';
  if (below >= DROP_AFTER_SECONDS && mayDrop) {
    const trial = { from: watch.tier, fps, frames: 0, seconds: 0 };
    return { ...watch, ...counted, tier: lowerTier(watch.tier), trial };
  }
  const canRaise = !watch.raised && watch.tier !== watch.ceiling;
  if (above >= RAISE_AFTER_SECONDS && canRaise) {
    return { ...watch, ...counted, tier: STEP_UP[watch.tier], raised: true };
  }
  return { ...watch, frames: 0, seconds: 0, below, above };
}

function judgeTrial(watch: TierWatch, trial: DropTrial): TierWatch {
  if (trial.seconds < TRIAL_SECONDS) return { ...watch, trial };
  const fps = trial.frames / trial.seconds;
  const helped = fps > HIGH_FPS || fps >= trial.fps * DROP_GAIN;
  const settled = { ...watch, trial: null, below: 0 };
  if (helped) return settled;
  if (watch.tier !== 'low') {
    return { ...settled, tier: lowerTier(watch.tier), trial: { ...trial, frames: 0, seconds: 0 } };
  }
  return { ...settled, tier: trial.from, capped: true };
}

function countTrial(watch: TierWatch, delta: number): TierWatch {
  if (watch.trial === null) return watch;
  const { trial } = watch;
  return judgeTrial(watch, { ...trial, frames: trial.frames + 1, seconds: trial.seconds + delta });
}

export function watchFrame(watch: TierWatch, delta: number): TierWatch {
  const long = delta > STALL_FRAME_SECONDS;
  if (long && !watch.stalled) return { ...watch, stalled: true };
  const next = countTrial(
    { ...watch, stalled: long, frames: watch.frames + 1, seconds: watch.seconds + delta },
    delta,
  );
  return next.seconds >= WINDOW_SECONDS ? judgeWindow(next) : next;
}
