export const QUALITY_WINDOW = 120;
const SLOW_FRAME_MS = 22;
const SLOW_FRAMES_TO_DROP = 90;
const GAP_MS = 250;
const MAX_RATIO = 2;
const MID_RATIO = 1.5;
const LOW_RATIO = 1;
const GAIN_TO_KEEP = 0.9;

interface Trial {
  from: number;
  meanMs: number;
}

export interface Quality {
  ratio: number;
  frames: readonly number[];
  trial: Trial | null;
  settled: boolean;
}

export function qualityStart(ratio: number): Quality {
  return { ratio, frames: [], trial: null, settled: false };
}

export function nextPixelRatio(frameTimes: readonly number[], current: number): number {
  if (frameTimes.length < QUALITY_WINDOW) return current;
  const slowFrames = frameTimes.slice(-QUALITY_WINDOW).filter((ms) => ms > SLOW_FRAME_MS).length;
  if (slowFrames < SLOW_FRAMES_TO_DROP) return current;
  return Math.min(current, current > MID_RATIO ? MID_RATIO : LOW_RATIO);
}

function meanOf(frames: readonly number[]): number {
  return frames.reduce((sum, ms) => sum + ms, 0) / frames.length;
}

export function stepQuality(quality: Quality, dtMs: number): Quality {
  if (quality.settled || dtMs > GAP_MS) return quality;
  const frames = [...quality.frames.slice(1 - QUALITY_WINDOW), dtMs];
  if (frames.length < QUALITY_WINDOW) return { ...quality, frames };
  const meanMs = meanOf(frames);
  const { trial } = quality;
  if (trial !== null && meanMs > trial.meanMs * GAIN_TO_KEEP) {
    return { ratio: trial.from, frames: [], trial: null, settled: true };
  }
  const ratio = nextPixelRatio(frames, quality.ratio);
  if (ratio === quality.ratio) return { ...quality, frames, trial: null };
  return { ratio, frames: [], trial: { from: quality.ratio, meanMs }, settled: false };
}

export interface PixelRatioTarget {
  stats(): { pixelRatio: number };
  setPixelRatio(ratio: number): void;
}

export function applyPixelRatio(target: PixelRatioTarget, ratio: number): void {
  if (target.stats().pixelRatio !== ratio) target.setPixelRatio(ratio);
}

export interface StageSettings {
  pixelRatio: number;
  antialias: boolean;
}

export function stageSettings(deviceRatio: number, forcedRatio?: number): StageSettings {
  const deviceStart = Math.min(deviceRatio, MAX_RATIO);
  return { pixelRatio: forcedRatio ?? deviceStart, antialias: deviceStart >= MAX_RATIO };
}
