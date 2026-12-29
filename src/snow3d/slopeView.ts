import { PerspectiveCamera, WebGLRenderer } from 'three';
import type { Obstacle } from '../core/snow/course';
import type { SnowPhase } from '../core/snow/flow';
import type { Ride, Steer } from '../core/snow/ride';
import { RIDER_CLOCK_START, tickRiderClock } from '../core/snow/riderClock';
import { approachPose, CRASH_TUMBLE_MS, type PoseTarget, riderPose } from '../core/snow/riderPose';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { mountLayer } from './layer';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import {
  approachView,
  type CameraView,
  RIDER_SCALE,
  shownObstacles,
  viewFor,
  wallTrees,
} from './slopeLayout';
import {
  createForest,
  createGround,
  createSlopeScene,
  disposeMeshes,
  placeForest,
} from './slopeProps';

export interface SlopeFrame {
  phase: SnowPhase;
  ride: Ride;
  steer: Steer;
  dtMs: number;
  still: boolean;
}

export interface SlopeView {
  render(frame: SlopeFrame, chunks: readonly Obstacle[][]): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;

export function createSlopeView(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
): SlopeView {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  const layer = mountLayer(host, canvas, phaserCanvas, hooks);
  const scene = createSlopeScene();
  const camera = new PerspectiveCamera(1, 1, 0.1, VIEW_AHEAD + 20);
  const ground = createGround();
  const forest = createForest();
  const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
  rider.group.scale.setScalar(RIDER_SCALE);
  scene.add(ground, forest.foliage, forest.trunks, forest.rocks, rider.group);
  let clock = RIDER_CLOCK_START;
  let pose: PoseTarget | null = null;
  let view: CameraView | null = null;
  let tMs = 0;

  const fitToCanvas = () => {
    const size = layer.sync();
    if (size === null) return;
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
  };

  const aim = (next: CameraView) => {
    camera.fov = next.fov;
    camera.position.set(...next.position);
    camera.lookAt(...next.target);
    camera.updateProjectionMatrix();
  };

  return {
    render(frame, chunks) {
      fitToCanvas();
      const { phase, ride, dtMs, still } = frame;
      tMs += dtMs;
      clock = tickRiderClock(clock, frame, dtMs);
      const crashMs = still ? Math.max(clock.crashMs ?? 0, CRASH_TUMBLE_MS) : (clock.crashMs ?? 0);
      const target = riderPose({ phase, ride, steerIdleMs: clock.steerIdleMs, crashMs });
      pose = pose === null || still ? target : approachPose(pose, target, dtMs);
      rider.apply(pose, { tMs, dtMs, still });
      rider.group.position.set(ride.x, 0, -ride.z);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      const viewInput = { phase, ride, crashMs: clock.crashMs };
      placeForest(forest, shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], viewInput));
      const wanted = viewFor(viewInput);
      view = view === null ? wanted : approachView(view, wanted, dtMs);
      aim(view);
      renderer.render(scene, camera);
    },
    dispose() {
      layer.dispose();
      disposeMeshes(scene);
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
