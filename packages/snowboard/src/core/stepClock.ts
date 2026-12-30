import type { Tier } from './quality.ts';

type StepTime = { mean: number; worst: number };

export type FrameSample = {
  fps: number;
  calls: number;
  triangles: number;
  physics: StepTime | null;
};

export type StepClock = { record: (ms: number) => void; take: () => StepTime | null };

export function createStepClock(): StepClock {
  let total = 0;
  let count = 0;
  let worst = 0;
  return {
    record: (ms) => {
      total += ms;
      count += 1;
      worst = Math.max(worst, ms);
    },
    take: () => {
      if (count === 0) return null;
      const time = { mean: total / count, worst };
      total = 0;
      count = 0;
      worst = 0;
      return time;
    },
  };
}

export function statsLines(sample: FrameSample, tier: Tier): string[] {
  const triangles = `${(sample.triangles / 1000).toFixed(1)}k tris`;
  const frame = [`${sample.fps} fps`, `${sample.calls} draws`, triangles, tier].join(' · ');
  const { physics } = sample;
  if (!physics) return [frame];
  return [frame, `physics ${physics.mean.toFixed(2)} ms · max ${physics.worst.toFixed(2)}`];
}
