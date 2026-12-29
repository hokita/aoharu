import type { Obstacle } from '../core/snow/course';
import { type MotionFrame, RIDER_MOTION_START, stepRiderMotion } from '../core/snow/riderMotion';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import { RIDER_SCALE, shownObstacles, stepCamera, wallTrees } from './slopeLayout';
import {
  createForest,
  createGround,
  createSlopeScene,
  disposeMeshes,
  placeForest,
} from './slopeProps';
import { createStage } from './stage';

export interface SlopeView {
  render(frame: MotionFrame, chunks: readonly Obstacle[][]): void;
  dispose(): void;
}

export function createSlopeView(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
): SlopeView {
  const stage = createStage(host, phaserCanvas, hooks);
  const scene = createSlopeScene();
  const ground = createGround();
  const forest = createForest();
  const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
  rider.group.scale.setScalar(RIDER_SCALE);
  scene.add(ground, forest.foliage, forest.trunks, forest.rocks, rider.group);
  let motion = RIDER_MOTION_START;
  let chase: number | null = null;
  let tMs = 0;

  return {
    render(frame, chunks) {
      const { phase, ride, dtMs, still } = frame;
      tMs += dtMs;
      const next = stepRiderMotion(motion, frame);
      motion = next;
      rider.apply(next.pose, { tMs, dtMs, still });
      rider.group.position.set(ride.x, 0, -ride.z);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      const viewInput = { phase, ride, crashMs: next.clock.crashMs };
      placeForest(forest, shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], viewInput));
      const shot = stepCamera(chase, viewInput, dtMs, still);
      chase = shot.chase;
      stage.draw(scene, shot.view);
    },
    dispose() {
      rider.dispose();
      disposeMeshes(scene);
      stage.dispose();
    },
  };
}
