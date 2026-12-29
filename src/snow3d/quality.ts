export const QUALITY_WINDOW = 120;
const SLOW_MEAN_MS = 22;
const GAP_MS = 250;
const MID_RATIO = 1.5;
const LOW_RATIO = 1;

export interface Quality {
  ratio: number;
  frames: readonly number[];
}

export function qualityStart(ratio: number): Quality {
  return { ratio, frames: [] };
}

export function nextPixelRatio(frameTimes: readonly number[], current: number): number {
  if (frameTimes.length < QUALITY_WINDOW) return current;
  const recent = frameTimes.slice(-QUALITY_WINDOW);
  const mean = recent.reduce((sum, ms) => sum + ms, 0) / recent.length;
  if (mean <= SLOW_MEAN_MS) return current;
  return Math.min(current, current > MID_RATIO ? MID_RATIO : LOW_RATIO);
}

export function stepQuality(quality: Quality, dtMs: number): Quality {
  if (dtMs > GAP_MS) return quality;
  const frames = [...quality.frames.slice(1 - QUALITY_WINDOW), dtMs];
  const ratio = nextPixelRatio(frames, quality.ratio);
  return ratio === quality.ratio ? { ratio, frames } : qualityStart(ratio);
}
