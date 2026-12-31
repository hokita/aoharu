import type { Vec3 } from './ride.ts';
import type { Phase } from './run.ts';

export const AIR_CAMERA = {
  minAirSeconds: 0.8,
  back: 1.2,
  up: 0.6,
  inSeconds: 0.25,
  outSeconds: 0.4,
  hipHeight: 0.9,
};

export function isLongAir(phase: Phase, expectedAir: number): boolean {
  return phase === 'air' && expectedAir >= AIR_CAMERA.minAirSeconds;
}

export function airPull(pull: number, wanted: boolean, dt: number): number {
  const next = wanted ? pull + dt / AIR_CAMERA.inSeconds : pull - dt / AIR_CAMERA.outSeconds;
  return Math.min(1, Math.max(0, next));
}

export function pullShown(pull: number): number {
  return pull * pull * (3 - 2 * pull);
}

export function pulledBack(eye: Vec3, heading: number, shown: number): Vec3 {
  return {
    x: eye.x - Math.sin(heading) * AIR_CAMERA.back * shown,
    y: eye.y + AIR_CAMERA.up * shown,
    z: eye.z - Math.cos(heading) * AIR_CAMERA.back * shown,
  };
}

export function aimedAtHips(target: Vec3, rider: Vec3, shown: number): Vec3 {
  return {
    x: target.x + (rider.x - target.x) * shown,
    y: target.y + (rider.y + AIR_CAMERA.hipHeight - target.y) * shown,
    z: target.z + (rider.z - target.z) * shown,
  };
}
