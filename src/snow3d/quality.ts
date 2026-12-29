export const QUALITY_WINDOW = 120;
const SLOW_FRAME_MS = 22;
const SLOW_FRAMES_TO_DROP = 90;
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
  const slowFrames = frameTimes.slice(-QUALITY_WINDOW).filter((ms) => ms > SLOW_FRAME_MS).length;
  if (slowFrames < SLOW_FRAMES_TO_DROP) return current;
  return Math.min(current, current > MID_RATIO ? MID_RATIO : LOW_RATIO);
}

export function stepQuality(quality: Quality, dtMs: number): Quality {
  if (dtMs > GAP_MS) return quality;
  const frames = [...quality.frames.slice(1 - QUALITY_WINDOW), dtMs];
  const ratio = nextPixelRatio(frames, quality.ratio);
  return ratio === quality.ratio ? { ratio, frames } : qualityStart(ratio);
}
