import { type Camera, PerspectiveCamera } from 'three';

import { longAirAfter } from '../core/airCamera.ts';
import { followRig, type Rig, startRig } from '../core/camera.ts';
import { pinesAround, SEGMENT_LENGTH } from '../core/course.ts';
import type { PineSpot } from '../core/crowns.ts';
import { introView, swingLevel, swingView } from '../core/intro.ts';
import type { Ride } from '../core/ride.ts';
import { isTouchdown, type Phase } from '../core/run.ts';
import { toWorld } from '../core/slope.ts';
import { verticalFov } from '../core/view.ts';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type ChaseFollower = (camera: Camera, ride: Ride, phase: Phase, dt: number) => void;

export function chaseFollower(): ChaseFollower {
  let rig: Rig | null = null;
  let lastPhase: Phase | null = null;
  let longAir = false;
  let pineSegment: number | null = null;
  let pines: PineSpot[] = [];
  let sinceStart = Number.POSITIVE_INFINITY;

  return (camera, ride, phase, dt) => {
    const segment = Math.floor(ride.position.z / SEGMENT_LENGTH);
    if (segment !== pineSegment) {
      pineSegment = segment;
      pines = pinesAround(ride.position.z);
    }
    const landed = isTouchdown(phase) && !(lastPhase && isTouchdown(lastPhase));
    longAir = longAirAfter(longAir, lastPhase, phase, ride);
    lastPhase = phase;
    const lens = camera instanceof PerspectiveCamera ? camera : null;
    const fov = verticalFov(lens ? lens.aspect : 1);
    rig = rig
      ? followRig(rig, { ride, landed, longAir, reduceMotion: reducedMotion(), pines, fov }, dt)
      : startRig(ride, pines, fov);
    if (lens && lens.fov !== rig.fov) {
      lens.fov = rig.fov;
      lens.updateProjectionMatrix();
    }
    sinceStart = phase === 'ready' ? 0 : sinceStart + dt;
    const level = phase === 'ready' ? 0 : swingLevel(sinceStart, reducedMotion());
    const frame = { aspect: lens ? lens.aspect : 1, fov };
    const view = swingView(introView(ride, frame), rig, ride.position, level);
    const eye = toWorld(view.position);
    const aim = toWorld(view.target);
    camera.position.set(eye.x, eye.y, eye.z);
    camera.lookAt(aim.x, aim.y, aim.z);
  };
}
