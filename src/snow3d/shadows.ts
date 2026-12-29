import { DirectionalLight, Vector3 } from 'three';
import type { Ride } from '../core/snow/ride';
import { HALF_WIDTH } from '../core/snow/tuning';
import type { MaterialSwitch } from './materials';
import type { RenderTier } from './quality';

const SUN_FROM_TARGET = new Vector3(-10, 16, -6);
const SUN_AIM_AHEAD = 14;
const CASTERS_BEHIND = 3;
const CASTERS_AHEAD = 35;
const CASTERS_ACROSS = HALF_WIDTH + 3.4;
const TALLEST_TREE = 4;
const RIDER_TALL = 2.4;
const HIGHEST_AIR = 5;
const CASTERS_TOP = Math.max(TALLEST_TREE, HIGHEST_AIR + RIDER_TALL);
const DEPTH_MARGIN = 2;
const EDGE_MARGIN = 0.5;
const COURSE_AHEAD = new Vector3(0, 0, -1);
const EDGE_BLUR_AT_1024 = 2;
const FINEST_MAP = 1024;
const SURFACE_OFFSET = 0.03;

export function createSun(): DirectionalLight {
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.castShadow = true;
  sun.shadow.normalBias = SURFACE_OFFSET;
  sun.shadow.camera.up.copy(COURSE_AHEAD);
  return sun;
}

function casterCorners(ride: Ride): Vector3[] {
  const corners: Vector3[] = [];
  for (const x of [-CASTERS_ACROSS, CASTERS_ACROSS])
    for (const ahead of [-CASTERS_BEHIND, CASTERS_AHEAD])
      for (const y of [0, CASTERS_TOP]) corners.push(new Vector3(x, y, -(ride.z + ahead)));
  return corners;
}

function texelAligned(
  low: number,
  high: number,
  slopeOrigin: number,
  texels: number,
): [number, number] {
  const size = high - low + 2 * EDGE_MARGIN;
  const texel = size / texels;
  const alignedLow = Math.floor((low - EDGE_MARGIN - slopeOrigin) / texel) * texel + slopeOrigin;
  return [alignedLow, alignedLow + size];
}

export function placeSun(sun: DirectionalLight, ride: Ride): void {
  const target = new Vector3(0, 0, -(ride.z + SUN_AIM_AHEAD));
  sun.target.position.copy(target);
  sun.position.copy(target).add(SUN_FROM_TARGET);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
  const camera = sun.shadow.camera;
  camera.position.copy(sun.position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const view = casterCorners(ride).map((corner) => corner.applyMatrix4(camera.matrixWorldInverse));
  const span = (axis: 'x' | 'y' | 'z') => view.map((corner) => corner[axis]);
  const slopeOrigin = new Vector3().applyMatrix4(camera.matrixWorldInverse);
  const { mapSize } = sun.shadow;
  [camera.left, camera.right] = texelAligned(
    Math.min(...span('x')),
    Math.max(...span('x')),
    slopeOrigin.x,
    mapSize.x,
  );
  [camera.bottom, camera.top] = texelAligned(
    Math.min(...span('y')),
    Math.max(...span('y')),
    slopeOrigin.y,
    mapSize.y,
  );
  camera.near = Math.max(0.1, -Math.max(...span('z')) - DEPTH_MARGIN);
  camera.far = -Math.min(...span('z')) + DEPTH_MARGIN;
  camera.updateProjectionMatrix();
}

export function blobShown(ride: Ride, tier: RenderTier): boolean {
  return ride.air !== null || tier.shadowMap === 0;
}

export interface ShadowRig {
  sun: DirectionalLight;
  shadowMap: { autoUpdate: boolean };
  materials: MaterialSwitch;
}

export function applyTier(rig: ShadowRig, tier: RenderTier): void {
  const { shadow } = rig.sun;
  const casting = tier.shadowMap > 0;
  shadow.intensity = casting ? 1 : 0;
  rig.shadowMap.autoUpdate = casting;
  if (casting) shadow.radius = (EDGE_BLUR_AT_1024 * tier.shadowMap) / FINEST_MAP;
  if (casting && shadow.mapSize.x !== tier.shadowMap) {
    shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
    shadow.map?.dispose();
    shadow.map = null;
  }
  rig.materials.use(tier.standard);
}
