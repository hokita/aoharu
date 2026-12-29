export interface FpsMeter {
  elapsedMs: number;
  frames: number;
  fps: number | null;
}

export interface DrawStats {
  pixelRatio: number;
  calls: number;
  triangles: number;
}

const SECOND_MS = 1000;

export const FPS_START: FpsMeter = { elapsedMs: 0, frames: 0, fps: null };

export function stepFps(meter: FpsMeter, dtMs: number): FpsMeter {
  const elapsedMs = meter.elapsedMs + dtMs;
  const frames = meter.frames + 1;
  if (elapsedMs < SECOND_MS) return { elapsedMs, frames, fps: meter.fps };
  return { elapsedMs: 0, frames: 0, fps: Math.round((frames * SECOND_MS) / elapsedMs) };
}

export function debugLine(fps: number | null, stats: DrawStats): string {
  const thousands = (stats.triangles / 1000).toFixed(1);
  return `${fps ?? '—'} fps · ${stats.pixelRatio}x · ${stats.calls} calls · ${thousands}k tris`;
}
