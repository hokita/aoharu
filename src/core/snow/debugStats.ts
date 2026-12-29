import { isDebug } from '../debug';

export interface FpsReading {
  fps: number | null;
  worstMs: number | null;
}

export interface FpsMeter extends FpsReading {
  elapsedMs: number;
  frames: number;
  longestMs: number;
}

export interface DrawStats {
  pixelRatio: number;
  calls: number;
  triangles: number;
}

const SECOND_MS = 1000;

export const FPS_START: FpsMeter = {
  elapsedMs: 0,
  frames: 0,
  longestMs: 0,
  fps: null,
  worstMs: null,
};

export function stepFps(meter: FpsMeter, frameMs: number): FpsMeter {
  const elapsedMs = meter.elapsedMs + frameMs;
  const frames = meter.frames + 1;
  const longestMs = Math.max(meter.longestMs, frameMs);
  if (elapsedMs < SECOND_MS) return { ...meter, elapsedMs, frames, longestMs };
  return {
    elapsedMs: 0,
    frames: 0,
    longestMs: 0,
    fps: Math.round((frames * SECOND_MS) / elapsedMs),
    worstMs: Math.round(longestMs),
  };
}

export function debugLine(reading: FpsReading, stats: DrawStats): string {
  const thousands = (stats.triangles / 1000).toFixed(1);
  return `${reading.fps ?? '—'} fps · ${reading.worstMs ?? '—'} ms max · ${stats.pixelRatio}x · ${stats.calls} calls · ${thousands}k tris`;
}

export function debugReadout(search: string, reading: FpsReading, stats: DrawStats): string | null {
  return isDebug(search) ? debugLine(reading, stats) : null;
}
