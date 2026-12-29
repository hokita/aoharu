import {
  type DirectionalLight,
  DoubleSide,
  type InstancedMesh,
  type Scene,
  type Texture,
} from 'three';
import type { Obstacle } from '../core/snow/course';
import { visibleRamps } from '../core/snow/ramps';
import type { Ride } from '../core/snow/ride';
import { type BoardTrack, boardOnSnow, createBoardTrack } from './boardTrack';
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
import { stage1Lighting } from './slopeLighting';
import {
  createForest,
  createSlopeScene,
  disposeMeshes,
  type Forest,
  placeForest,
} from './slopeProps';
import { createSnowGround, type SnowGround } from './snowGround';
import { createStage, type Stage, type StageStats } from './stage';

export interface SlopeView {
  render(frame: SlopeFrameInput, chunks: readonly (readonly Obstacle[])[]): void;
  stats(): StageStats;
  dispose(): void;
}

export interface SlopeWorld {
  scene: Scene;
  sun: DirectionalLight;
  shadows: boolean;
  ground: SnowGround;
  track: BoardTrack | null;
  forest: Forest;
  ramps: InstancedMesh;
}

export interface RiderMaps {
  face: Texture;
  board: Texture;
}

export function buildSlopeWorld(search: string): SlopeWorld {
  const look = lookFor(search);
  const { scene, sun } = createSlopeScene(look);
  const ground = createSnowGround(look);
  const track = look === 'stage1' ? createBoardTrack() : null;
  const forest = createForest(look);
  const shadows = look === 'stage1';
  forest.nearTrees.castShadow = shadows;
  forest.rocks.castShadow = shadows;
  const treeSkin = forest.nearTrees.material;
  if (shadows && !Array.isArray(treeSkin)) treeSkin.shadowSide = DoubleSide;
  ground.mesh.receiveShadow = shadows;
  const ramps = createRamps();
  ramps.castShadow = shadows;
  ramps.receiveShadow = shadows;
  scene.add(ground.mesh, forest.nearTrees, forest.farTrees, forest.rocks, ramps);
  if (track !== null) scene.add(track.mesh);
  return { scene, sun, shadows, ground, track, forest, ramps };
}

export function followRide(world: SlopeWorld, ride: Ride): void {
  world.ground.follow(ride.z);
  world.track?.update({ x: ride.x, z: ride.z, grounded: boardOnSnow(ride) });
}

export function createSlopeView(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
  pixelRatio: number | undefined,
  search: string,
): SlopeView {
  return slopeViewOn(createStage(host, phaserCanvas, hooks, pixelRatio), buildSlopeWorld(search), {
    face: faceTexture(),
    board: boardTexture(),
  });
}

export function slopeViewOn(stage: Stage, world: SlopeWorld, maps: RiderMaps): SlopeView {
  const { scene, ground, forest, ramps } = world;
  const rider = buildRider(RIDER_PALETTE, maps);
  rider.group.scale.setScalar(RIDER_SCALE);
  const spray = createSpray();
  scene.add(rider.group, spray);
  const lighting = world.shadows
    ? stage1Lighting(stage, { ...world, lit: [ground.mesh, forest.rocks, ramps] }, rider)
    : null;
  let state = slopeFrameStart(stage.stats().pixelRatio, { shadows: world.shadows });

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
      followRide(world, ride);
      placeForest(
        forest,
        shownObstacles([...chunks.flat(), ...wallTrees(ride.z)], next.viewInput),
        ride.z,
      );
      placeSpray(spray, next.chips);
      lighting?.follow(ride, next);
      applyPixelRatio(stage, next.pixelRatio);
      stage.draw(scene, next.view);
    },
    stats: () => stage.stats(),
    dispose() {
      lighting?.dispose();
      rider.dispose();
      ground.dispose();
      disposeMeshes(scene);
      stage.dispose();
    },
  };
}
