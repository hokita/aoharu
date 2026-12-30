import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';

import type { FrameSample, StepClock } from '../core/stepClock.ts';

const SAMPLE_SECONDS = 0.5;

export function FrameStats({
  onSample,
  clock,
}: {
  onSample: (sample: FrameSample) => void;
  clock?: StepClock;
}) {
  const window = useRef({ frames: 0, seconds: 0 });
  useFrame(({ gl }, delta) => {
    const current = window.current;
    current.frames += 1;
    current.seconds += delta;
    if (current.seconds < SAMPLE_SECONDS) return;
    onSample({
      fps: Math.round(current.frames / current.seconds),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      physics: clock?.take() ?? null,
    });
    current.frames = 0;
    current.seconds = 0;
  });
  return null;
}
