import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import type { WebGLRenderer } from 'three';

import { SEGMENT_LENGTH } from '../core/course.ts';
import type { FrameJournal } from '../core/frameJournal.ts';
import { watchCollections } from '../core/gcCanary.ts';
import {
  COLLECTED,
  type CollectionKind,
  FULL_COLLECTED,
  frameCost,
  type HitchLog,
  noteCollection,
  recordFrame,
} from '../core/hitchLog.ts';
import { toSlope } from '../core/slope.ts';

const BEFORE_EVERY_OTHER_FRAME_CALLBACK = -1;

type OpenFrame = { start: number; renderStart: number | null; renderEnd: number | null };
type Kept = { run: number | null; log: HitchLog };
type Seen = { programs: number; textures: number; geometries: number; segment: number | null };

const EMPTY_LOG: HitchLog = { worst: [], collections: 0, full: 0 };

function noteFirstUse(gl: WebGLRenderer, seen: Seen, note: (label: string) => void): void {
  const programs = gl.info.programs?.length ?? 0;
  const { textures, geometries } = gl.info.memory;
  if (programs > seen.programs) note('new program');
  if (textures > seen.textures) note('new texture');
  if (geometries > seen.geometries) note('new geometry');
  seen.programs = programs;
  seen.textures = textures;
  seen.geometries = geometries;
}

export function useHitchLog(
  journal: FrameJournal | undefined,
  runStartedAt: number | null,
  paused: boolean,
): RefObject<Kept> {
  const kept = useRef<Kept>({ run: null, log: EMPTY_LOG });
  const open = useRef<OpenFrame | null>(null);
  const seen = useRef<Seen>({ programs: 0, textures: 0, geometries: 0, segment: null });
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const before = scene.onBeforeRender;
    const after = scene.onAfterRender;
    scene.onBeforeRender = (...args) => {
      before.apply(scene, args);
      const frame = open.current;
      if (frame && frame.renderStart === null) frame.renderStart = performance.now();
    };
    scene.onAfterRender = (...args) => {
      after.apply(scene, args);
      const frame = open.current;
      if (frame) frame.renderEnd = performance.now();
    };
    return () => {
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }, [scene]);

  const run = useRef(runStartedAt);
  run.current = runStartedAt;
  const counting = useRef(!paused);
  counting.current = !paused;

  useEffect(() => {
    if (!journal) return;
    const collected = (kind: CollectionKind) => {
      if (!counting.current || document.hidden) return;
      const at = performance.now();
      journal.note(kind === 'full' ? FULL_COLLECTED : COLLECTED, at);
      const current = kept.current.run === run.current ? kept.current.log : EMPTY_LOG;
      const log = noteCollection(current, kind, at, run.current);
      kept.current = { run: run.current, log };
    };
    return watchCollections({ any: () => collected('any'), full: () => collected('full') });
  }, [journal]);

  useEffect(() => {
    if (!paused) open.current = null;
  }, [paused]);

  useEffect(() => {
    const onVisibility = () => {
      open.current = null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useFrame(({ gl, camera }) => {
    if (!journal) return;
    if (document.hidden) {
      open.current = null;
      return;
    }
    const start = performance.now();
    const previous = open.current;
    const stamp = previous?.start ?? start;
    noteFirstUse(gl, seen.current, (label) => journal.note(label, stamp));
    const segment = Math.floor(toSlope(camera.position).z / SEGMENT_LENGTH);
    if (seen.current.segment !== null && segment !== seen.current.segment) {
      journal.note('camera segment', start);
    }
    seen.current.segment = segment;
    if (previous) {
      const { physics, notes } = journal.between(previous.start, start);
      const cost = frameCost({ ...previous, next: start, physics, notes }, runStartedAt);
      const log = kept.current.run === runStartedAt ? kept.current.log : EMPTY_LOG;
      const next = cost ? recordFrame(log, cost) : log;
      if (next !== kept.current.log || kept.current.run !== runStartedAt) {
        kept.current = { run: runStartedAt, log: next };
      }
    }
    open.current = { start, renderStart: null, renderEnd: null };
  }, BEFORE_EVERY_OTHER_FRAME_CALLBACK);

  return kept;
}
