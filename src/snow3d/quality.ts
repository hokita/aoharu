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
  shadowsOff: boolean;
  meanMs: number;
}

export interface Quality {
  ratio: number;
  shadowsOff: boolean;
  canDropShadows: boolean;
  frames: readonly number[];
  trial: Trial | null;
  settled: boolean;
  fresh: boolean;
}

export interface RenderTier {
  ratio: number;
  shadowMap: 0 | 512 | 1024;
  standard: boolean;
}

export function qualityStart(ratio: number, { shadows = false } = {}): Quality {
  return {
    ratio,
    shadowsOff: false,
    canDropShadows: shadows,
    frames: [],
    trial: null,
    settled: false,
    fresh: false,
  };
}

export function renderTier(ratio: number, shadowsOff: boolean): RenderTier {
  const shadowMap = shadowsOff ? 0 : ratio >= MAX_RATIO ? 1024 : 512;
  return { ratio, shadowMap, standard: ratio > LOW_RATIO };
}

function tooSlow(frameTimes: readonly number[]): boolean {
  if (frameTimes.length < QUALITY_WINDOW) return false;
  const slowFrames = frameTimes.slice(-QUALITY_WINDOW).filter((ms) => ms > SLOW_FRAME_MS).length;
  return slowFrames >= SLOW_FRAMES_TO_DROP;
}

export function nextPixelRatio(frameTimes: readonly number[], current: number): number {
  if (!tooSlow(frameTimes)) return current;
  return Math.min(current, current > MID_RATIO ? MID_RATIO : LOW_RATIO);
}

function meanOf(frames: readonly number[]): number {
  return frames.reduce((sum, ms) => sum + ms, 0) / frames.length;
}

function failedTrial(quality: Quality, trial: Trial): Quality {
  const reset = { ...quality, ratio: trial.from, frames: [], fresh: true };
  if (quality.canDropShadows && !quality.shadowsOff) {
    return { ...reset, shadowsOff: true, trial: { ...trial, shadowsOff: false } };
  }
  return { ...reset, shadowsOff: trial.shadowsOff, trial: null, settled: true };
}

export function stepQuality(quality: Quality, dtMs: number): Quality {
  if (quality.settled || dtMs > GAP_MS) return quality;
  if (quality.fresh) return { ...quality, fresh: false };
  const frames = [...quality.frames.slice(1 - QUALITY_WINDOW), dtMs];
  if (frames.length < QUALITY_WINDOW) return { ...quality, frames };
  const meanMs = meanOf(frames);
  const { trial } = quality;
  if (trial !== null && meanMs > trial.meanMs * GAIN_TO_KEEP) return failedTrial(quality, trial);
  const ratio = nextPixelRatio(frames, quality.ratio);
  const from = { from: quality.ratio, shadowsOff: quality.shadowsOff, meanMs };
  if (ratio !== quality.ratio) return { ...quality, ratio, frames: [], trial: from, fresh: true };
  if (tooSlow(frames) && quality.canDropShadows && !quality.shadowsOff) {
    return { ...quality, shadowsOff: true, frames: [], trial: from, fresh: true };
  }
  return { ...quality, frames, trial: null };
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
