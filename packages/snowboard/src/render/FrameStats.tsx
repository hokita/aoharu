import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

import type { FrameJournal } from '../core/frameJournal.ts';
import { type FrameSample, runFloor, type StepClock } from '../core/stepClock.ts';
import { textureMegabytes } from '../core/textureMemory.ts';
import { sceneTextures } from './sceneTextures.ts';
import { useHitchLog } from './useHitchLog.ts';

const SAMPLE_SECONDS = 0.5;

const freshWindow = () => ({ frames: 0, startedAt: performance.now() });

export function FrameStats({
  onSample,
  clock,
  run,
  paused = false,
  journal,
}: {
  onSample: (sample: FrameSample) => void;
  clock?: StepClock;
  run?: { startedAt: number | null };
  paused?: boolean;
  journal?: FrameJournal;
}) {
  const window = useRef(freshWindow());
  const floor = useRef<{ run: number | null; fps: number | null }>({ run: null, fps: null });
  const runStartedAt = run?.startedAt ?? null;
  const hitches = useHitchLog(journal, runStartedAt, paused);

  useEffect(() => {
    if (!paused) window.current = freshWindow();
  }, [paused]);

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) window.current = freshWindow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useFrame(({ gl, scene }) => {
    if (document.hidden) {
      window.current = freshWindow();
      return;
    }
    const current = window.current;
    current.frames += 1;
    const now = performance.now();
    const seconds = (now - current.startedAt) / 1000;
    if (seconds < SAMPLE_SECONDS) return;
    const fps = Math.round(current.frames / seconds);
    const lowest = floor.current.run === runStartedAt ? floor.current.fps : null;
    const sampled = { fps, startedAt: current.startedAt / 1000 };
    floor.current = { run: runStartedAt, fps: runFloor(lowest, sampled, runStartedAt) };
    onSample({
      fps,
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textureMegabytes: textureMegabytes(sceneTextures(scene)),
      physics: clock?.take() ?? null,
      run: run ? { minFps: floor.current.fps } : null,
      hitches: journal ? hitches.current.frames : null,
    });
    window.current = { frames: 0, startedAt: now };
  });
  return null;
}
