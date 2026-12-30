import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';

import type { FrameSample, StepClock } from '../core/stepClock.ts';
import { textureMegabytes } from '../core/textureMemory.ts';
import { sceneTextures } from './sceneTextures.ts';

const SAMPLE_SECONDS = 0.5;

export function FrameStats({
  onSample,
  clock,
}: {
  onSample: (sample: FrameSample) => void;
  clock?: StepClock;
}) {
  const window = useRef({ frames: 0, startedAt: performance.now() });
  useFrame(({ gl, scene }) => {
    const current = window.current;
    current.frames += 1;
    const now = performance.now();
    const seconds = (now - current.startedAt) / 1000;
    if (seconds < SAMPLE_SECONDS) return;
    onSample({
      fps: Math.round(current.frames / seconds),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textureMegabytes: textureMegabytes(sceneTextures(scene)),
      physics: clock?.take() ?? null,
    });
    current.frames = 0;
    current.startedAt = now;
  });
  return null;
}
