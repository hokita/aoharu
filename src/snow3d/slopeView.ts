import type { Mesh, Scene } from 'three';
import type { Obstacle } from '../core/snow/course';
import { visibleRamps } from '../core/snow/ramps';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { createSpray, placeSpray } from './effects';
import { lookFor } from './look';
import { applyPixelRatio } from './quality';
import { createRamps, placeRamps } from './ramps';
import { boardTexture } from './rider/boardGraphic';
import { buildRider } from './rider/buildRider';
import { faceTexture } from './rider/faceTexture';
import { RIDER_PALETTE } from './rider/parts';
import { type SlopeFrameInput, slopeFrameStart, stepSlopeFrame } from './slopeFrame';
import {
  RIDER_SCALE,
  riderPitch,
  riderYaw,
  shadowUnder,
  shownObstacles,
  wallTrees,
} from './slopeLayout';
import {
  createForest,
  createGround,
  createSlopeScene,
  disposeMeshes,
  type Forest,
  placeForest,
} from './slopeProps';
import { createStage, type StageStats } from './stage';

export interface SlopeView {
  render(frame: SlopeFrameInput, chunks: readonly (readonly Obstacle[])[]): void;
  stats(): StageStats;
  dispose(): void;
}

export interface SlopeWorld {
  scene: Scene;
  ground: Mesh;
  forest: Forest;
}

export function buildSlopeWorld(search: string): SlopeWorld {
  const look = lookFor(search);
  const scene = createSlopeScene();
  const ground = createGround();
  const forest = createForest(look);
  scene.add(ground, forest.nearTrees, forest.farTrees, forest.rocks);
  return { scene, ground, forest };
}

export function createSlopeView(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
  pixelRatio: number | undefined,
  search: string,
): SlopeView {
  const stage = createStage(host, phaserCanvas, hooks, pixelRatio);
  const { scene, ground, forest } = buildSlopeWorld(search);
  const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
  rider.group.scale.setScalar(RIDER_SCALE);
  const spray = createSpray();
  const ramps = createRamps();
  scene.add(ramps, rider.group, spray);
  let state = slopeFrameStart(stage.stats().pixelRatio);

  return {
    render(frame, chunks) {
      const next = stepSlopeFrame(state, frame);
      state = next.state;
      const { ride } = frame;
      rider.apply(
        {
          ...next.pose,
          pitch: next.pose.pitch + riderPitch(ride),
          yaw: next.pose.yaw + riderYaw(next.viewInput),
        },
        next.clock,
      );
      rider.dropShadow(shadowUnder(ride));
      rider.group.position.set(ride.x, ride.y, -ride.z);
      placeRamps(ramps, visibleRamps(ride.seed, ride.z));
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      placeForest(
        forest,
        shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], next.viewInput),
        ride.z,
      );
      placeSpray(spray, next.chips);
      applyPixelRatio(stage, next.pixelRatio);
      stage.draw(scene, next.view);
    },
    stats: () => stage.stats(),
    dispose() {
      rider.dispose();
      disposeMeshes(scene);
      stage.dispose();
    },
  };
}
