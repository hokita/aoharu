import { initialRide } from '../../src/core/snow/ride';
import { POSES } from '../../src/core/snow/riderPose';
import { scale, type Vec3 } from '../../src/core/snow/vec';
import { HEIGHT, WIDTH } from '../../src/gameConfig';
import { RIDER_SCALE } from '../../src/snow3d/slopeLayout';
import type { RiderShot } from './RiderScene';
import type { ScenarioName } from './scenarioNames';

const PLAN_CLOSE_FOV = 32;
const PLAN_FACE_FOV = 28;

const portraitFovMatching = (squareFovDeg: number) => {
  const half = Math.tan((squareFovDeg * Math.PI) / 360) / (WIDTH / HEIGHT);
  return (Math.atan(half) * 360) / Math.PI;
};

const SPOT = initialRide(1);
const CLOSE_FOV = portraitFovMatching(PLAN_CLOSE_FOV);
const FACE_FOV = portraitFovMatching(PLAN_FACE_FOV);

const close = (position: Vec3, target: Vec3, fov = CLOSE_FOV) => ({
  position: scale(position, RIDER_SCALE),
  target: scale(target, RIDER_SCALE),
  fov,
});

export const RIDER_SHOTS: Partial<Record<ScenarioName, RiderShot>> = {
  'snow-rider-idle': { pose: POSES.title, view: close([3.0, 1.7, 2.6], [0, 0.85, 0]) },
  'snow-rider-carve-right': { pose: POSES.carveRight, view: close([1.6, 2.0, 3.4], [0.1, 0.7, 0]) },
  'snow-rider-carve-left': { pose: POSES.carveLeft, view: close([1.6, 2.0, 3.4], [-0.1, 0.7, 0]) },
  'snow-rider-tuck': { pose: POSES.tuck, view: close([1.6, 1.9, 3.2], [0, 0.55, 0]) },
  'snow-rider-crash': { pose: POSES.crash, view: close([1.2, 2.4, 3.8], [-0.4, 0.4, 0]) },
  'snow-rider-result': { pose: POSES.result, view: close([3.2, 1.7, 2.4], [0, 0.95, -0.25]) },
  'snow-rider-face-title': {
    pose: POSES.title,
    view: close([0.58, 1.73, 0.65], [0, 1.62, 0], FACE_FOV),
  },
  'snow-rider-carve-spray': {
    pose: POSES.carveRight,
    view: close([1.6, 2.0, 3.4], [0.3, 0.6, 0.3]),
    motion: { ms: 700, spray: { phase: 'riding', ride: { ...SPOT, vx: 7 }, still: false } },
  },
  'snow-rider-crash-burst': {
    pose: POSES.crash,
    view: close([1.2, 2.4, 3.8], [-0.4, 0.4, 0]),
    motion: { ms: 200, spray: { phase: 'result', ride: { ...SPOT, crashed: true }, still: false } },
  },
  'snow-rider-breath': {
    pose: POSES.title,
    view: close([0.9, 1.75, 1.0], [0.15, 1.6, 0.1], FACE_FOV),
    motion: { ms: 650, spray: { phase: 'title', ride: SPOT, still: false } },
  },
  'snow-rider-face-result': {
    pose: POSES.result,
    view: close([0.58, 1.75, 0.6], [0, 1.64, 0], FACE_FOV),
  },
};
