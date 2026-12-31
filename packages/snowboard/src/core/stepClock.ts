import { type FrameCost, hitchLines, RUN_SETTLE_SECONDS } from './hitchLog.ts';
import type { Tier } from './quality.ts';
import type { Phase } from './run.ts';

type StepTime = { mean: number; worst: number; runWorst: number };

export type FrameSample = {
  fps: number;
  calls: number;
  triangles: number;
  textureMegabytes: number;
  physics: StepTime | null;
  run: { minFps: number | null } | null;
  hitches: FrameCost[] | null;
};

export function nextRunStart({
  previous,
  phase,
  restarted,
  now,
}: {
  previous: number | null;
  phase: Phase;
  restarted: boolean;
  now: number;
}): number | null {
  if (phase === 'ready') return null;
  return restarted ? now : (previous ?? now);
}

export function runFloor(
  floor: number | null,
  sample: { fps: number; startedAt: number },
  runStartedAt: number | null,
): number | null {
  if (runStartedAt === null || sample.startedAt < runStartedAt + RUN_SETTLE_SECONDS) return floor;
  return floor === null ? sample.fps : Math.min(floor, sample.fps);
}

export type StepClock = {
  record: (ms: number) => void;
  take: () => StepTime | null;
  restart: () => void;
};

export function createStepClock(): StepClock {
  let total = 0;
  let count = 0;
  let worst = 0;
  let runWorst = 0;
  return {
    record: (ms) => {
      total += ms;
      count += 1;
      worst = Math.max(worst, ms);
      runWorst = Math.max(runWorst, ms);
    },
    take: () => {
      if (count === 0) return null;
      const time = { mean: total / count, worst, runWorst };
      total = 0;
      count = 0;
      worst = 0;
      return time;
    },
    restart: () => {
      total = 0;
      count = 0;
      worst = 0;
      runWorst = 0;
    },
  };
}

export function statsLines(sample: FrameSample, tier: Tier): string[] {
  const triangles = `${(sample.triangles / 1000).toFixed(1)}k tris`;
  const frame = [`${sample.fps} fps`, `${sample.calls} draws`, triangles, tier].join(' · ');
  const textures = `textures ${sample.textureMegabytes.toFixed(1)} MB`;
  const { physics, run } = sample;
  const runLine = run ? [`run min ${run.minFps ?? '–'} fps`] : [];
  const physicsLine = physics
    ? [
        `physics ${physics.mean.toFixed(2)} ms · max ${physics.worst.toFixed(2)} · run max ${physics.runWorst.toFixed(2)}`,
      ]
    : [];
  const hitchLog = sample.hitches ? hitchLines(sample.hitches) : [];
  return [frame, ...runLine, textures, ...physicsLine, ...hitchLog];
}
