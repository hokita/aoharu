import type { Obstacle } from '../core/snow/course';
import type { MotionFrame } from '../core/snow/riderMotion';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { createSpray, placeSpray } from './effects';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import { slopeFrameStart, stepSlopeFrame } from './slopeFrame';
import { RIDER_SCALE, shownObstacles, wallTrees } from './slopeLayout';
import {
  createForest,
  createGround,
  createSlopeScene,
  disposeMeshes,
  placeForest,
} from './slopeProps';
import { createStage } from './stage';

export interface SlopeView {
  render(frame: MotionFrame, chunks: readonly (readonly Obstacle[])[]): void;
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
  const spray = createSpray();
  scene.add(ground, forest.foliage, forest.trunks, forest.rocks, rider.group, spray);
  let state = slopeFrameStart();

  return {
    render(frame, chunks) {
      const next = stepSlopeFrame(state, frame);
      state = next.state;
      const { ride } = frame;
      rider.apply(next.pose, next.clock);
      rider.group.position.set(ride.x, 0, -ride.z);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      placeForest(forest, shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], next.viewInput));
      placeSpray(spray, next.chips);
      stage.draw(scene, next.view);
    },
    dispose() {
      rider.dispose();
      disposeMeshes(scene);
      stage.dispose();
    },
  };
}
