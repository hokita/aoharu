import type { Tier } from './quality.ts';

type StepTime = { mean: number; worst: number; runWorst: number };

export type FrameSample = {
  fps: number;
  calls: number;
  triangles: number;
  textureMegabytes: number;
  physics: StepTime | null;
};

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
  const { physics } = sample;
  if (!physics) return [frame, textures];
  const { mean, worst, runWorst } = physics;
  return [
    frame,
    textures,
    `physics ${mean.toFixed(2)} ms · max ${worst.toFixed(2)} · run max ${runWorst.toFixed(2)}`,
  ];
}
