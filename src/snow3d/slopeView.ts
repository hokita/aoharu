import type { Obstacle } from '../core/snow/course';
import { type MotionFrame, RIDER_MOTION_START, stepRiderMotion } from '../core/snow/riderMotion';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { createSnowSpray } from './effects';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import { RIDER_SCALE, shakeView, shownObstacles, stepCamera, wallTrees } from './slopeLayout';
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

const SPRAY_SEED = 11;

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
  const spray = createSnowSpray(SPRAY_SEED);
  scene.add(ground, forest.foliage, forest.trunks, forest.rocks, rider.group, spray.mesh);
  let motion = RIDER_MOTION_START;
  let chase: number | null = null;
  let tMs = 0;

  return {
    render(frame, chunks) {
      const { phase, ride, dtMs, still } = frame;
      tMs += dtMs;
      const next = stepRiderMotion(motion, frame);
      motion = next;
      rider.apply(next.pose, { tMs, dtMs, still, steer: frame.steer });
      rider.group.position.set(ride.x, 0, -ride.z);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      const viewInput = { phase, ride, crashMs: next.clock.crashMs };
      placeForest(forest, shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], viewInput));
      spray.update(frame, dtMs);
      const shot = stepCamera(chase, viewInput, dtMs, still);
      chase = shot.chase;
      stage.draw(scene, shakeView(shot.view, next.clock.crashMs, still));
    },
    dispose() {
      rider.dispose();
      disposeMeshes(scene);
      stage.dispose();
    },
  };
}
