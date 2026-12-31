import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Object3D, WebGLRenderer } from 'three';

import type { BenchPass } from '../core/benchPlan.ts';
import {
  type BenchFrame,
  frameStrip,
  type Growth,
  newestProgram,
  type PassResult,
  type RouteEvent,
  routeEvent,
  summarizePass,
} from '../core/benchStats.ts';
import { watchCollections } from '../core/gcCanary.ts';
import { RUN_SETTLE_SECONDS } from '../core/hitchLog.ts';
import type { Phase } from '../core/run.ts';
import { trailVertices } from './Track.tsx';

const SAMPLE_EVERY_SECONDS = 5;
const STRIP_SLICES = 120;
const BEFORE_EVERY_OTHER_FRAME_CALLBACK = -1;

type Measured = {
  startedAt: number | null;
  last: number | null;
  newestProgram: number;
  hiddenSince: number | null;
  hiddenMs: number;
  frames: BenchFrame[];
  growth: Growth[];
  nextSample: number;
  collections: number;
  full: number;
  events: RouteEvent[];
  hidden: boolean;
  done: boolean;
};

function growthNow(gl: WebGLRenderer, scene: Object3D): Growth {
  return {
    geometries: gl.info.memory.geometries,
    textures: gl.info.memory.textures,
    programs: gl.info.programs?.length ?? 0,
    draws: gl.info.render.calls,
    trail: trailVertices(scene),
  };
}

type Props = {
  pass: BenchPass;
  ready: boolean;
  phase: Phase;
  rideSeconds: () => number;
  onDone: (result: PassResult) => void;
};

export function BenchDriver({ pass, ready, phase, rideSeconds, onDone }: Props) {
  const measured = useRef<Measured>({
    startedAt: null,
    last: null,
    newestProgram: 0,
    hiddenSince: null,
    hiddenMs: 0,
    frames: [],
    growth: [],
    nextSample: 0,
    collections: 0,
    full: 0,
    events: [],
    hidden: false,
    done: false,
  });

  const previousPhase = useRef(phase);

  useEffect(() => {
    const kind = routeEvent(previousPhase.current, phase);
    previousPhase.current = phase;
    const state = measured.current;
    if (kind === null || state.startedAt === null || state.done) return;
    const at = (performance.now() - state.startedAt - state.hiddenMs) / 1000;
    state.events.push({ at, kind });
  }, [phase]);

  useEffect(() => {
    const settled = () => {
      const { startedAt } = measured.current;
      return startedAt !== null && !document.hidden;
    };
    return watchCollections({
      any: () => {
        if (settled()) measured.current.collections += 1;
      },
      full: () => {
        if (settled()) measured.current.full += 1;
      },
    });
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      const state = measured.current;
      const now = performance.now();
      state.last = null;
      if (state.startedAt === null) return;
      if (document.hidden) {
        state.hidden = true;
        state.hiddenSince = now;
        return;
      }
      if (state.hiddenSince !== null) state.hiddenMs += now - state.hiddenSince;
      state.hiddenSince = null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useFrame(({ gl, scene }) => {
    const state = measured.current;
    if (!ready || state.done || document.hidden) return;
    const now = performance.now();
    const ride = rideSeconds() - RUN_SETTLE_SECONDS;
    const newest = newestProgram(gl.info.programs ?? []);
    const compiled = newest > state.newestProgram;
    state.newestProgram = newest;
    if (ride <= 0) {
      state.last = now;
      return;
    }
    state.startedAt ??= now;
    const elapsed = (now - state.startedAt - state.hiddenMs) / 1000;
    if (state.last !== null) state.frames.push({ at: elapsed, ms: now - state.last, compiled });
    state.last = now;
    if (elapsed >= state.nextSample) {
      state.growth.push(growthNow(gl, scene));
      state.nextSample += SAMPLE_EVERY_SECONDS;
    }
    if (ride < pass.seconds) return;
    state.done = true;
    state.growth.push(growthNow(gl, scene));
    onDone({
      name: pass.name,
      baseline: pass.off === null,
      summary: summarizePass(state.frames, elapsed),
      strip: frameStrip(state.frames, elapsed, STRIP_SLICES),
      growth: state.growth,
      collections: state.collections,
      full: state.full,
      events: state.events,
      hidden: state.hidden,
    });
  }, BEFORE_EVERY_OTHER_FRAME_CALLBACK);

  return null;
}
