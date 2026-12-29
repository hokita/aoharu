import { PerspectiveCamera, WebGLRenderer } from 'three';
import type { Obstacle } from '../core/snow/course';
import { type MotionFrame, RIDER_MOTION_START, stepRiderMotion } from '../core/snow/riderMotion';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { mountLayer } from './layer';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import { type CameraView, RIDER_SCALE, shownObstacles, stepCamera, wallTrees } from './slopeLayout';
import {
  createForest,
  createGround,
  createSlopeScene,
  disposeMeshes,
  placeForest,
} from './slopeProps';

export interface SlopeView {
  render(frame: MotionFrame, chunks: readonly Obstacle[][]): void;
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
  let motion = RIDER_MOTION_START;
  let chase: number | null = null;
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
      const next = stepRiderMotion(motion, frame);
      motion = next;
      rider.apply(next.pose, { tMs, dtMs, still });
      rider.group.position.set(ride.x, 0, -ride.z);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      const viewInput = { phase, ride, crashMs: motion.clock.crashMs };
      placeForest(forest, shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], viewInput));
      const shot = stepCamera(chase, viewInput, dtMs, still);
      chase = shot.chase;
      aim(shot.view);
      renderer.render(scene, camera);
    },
    dispose() {
      layer.dispose();
      rider.dispose();
      disposeMeshes(scene);
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
