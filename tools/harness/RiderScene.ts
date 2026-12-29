import Phaser from 'phaser';
import type { InstancedMesh } from 'three';
import type { PoseTarget } from '../../src/core/snow/poseTarget';
import type { SprayInput } from '../../src/core/snow/spray';
import { createSnowSpray } from '../../src/snow3d/effects';
import { boardTexture } from '../../src/snow3d/rider/boardGraphic';
import { buildRider, type RiderView } from '../../src/snow3d/rider/buildRider';
import { faceTexture } from '../../src/snow3d/rider/faceTexture';
import { RIDER_PALETTE } from '../../src/snow3d/rider/parts';
import { type CameraView, RIDER_SCALE } from '../../src/snow3d/slopeLayout';
import { createGround, createSlopeScene, disposeMeshes } from '../../src/snow3d/slopeProps';
import { createStage } from '../../src/snow3d/stage';

interface RiderMotion {
  ms: number;
  spray: SprayInput;
}

export interface RiderShot {
  pose: PoseTarget;
  view: CameraView;
  motion?: RiderMotion;
}

const STILL = { tMs: 400, dtMs: 16, still: true, steer: 0 };
const FRAME_MS = 16;
const SPRAY_SEED = 11;

function playMotion(rider: RiderView, pose: PoseTarget, motion: RiderMotion): InstancedMesh {
  const spray = createSnowSpray(SPRAY_SEED);
  const steer = Math.sign(motion.spray.ride.vx);
  for (let tMs = 0; tMs <= motion.ms; tMs += FRAME_MS) {
    rider.apply(pose, { tMs, dtMs: FRAME_MS, still: false, steer });
    spray.update(motion.spray, FRAME_MS);
  }
  return spray.mesh;
}

export class RiderScene extends Phaser.Scene {
  private shot: RiderShot | null = null;
  private draw: (() => void) | null = null;

  constructor() {
    super('Rider');
  }

  init(data: Partial<RiderShot>): void {
    this.shot =
      data.pose !== undefined && data.view !== undefined
        ? { pose: data.pose, view: data.view, motion: data.motion }
        : null;
  }

  create(): void {
    const host = this.game.canvas.parentElement;
    if (host === null || this.shot === null)
      throw new Error('the rider shot needs a pose, a view and a host');
    const { pose, view, motion } = this.shot;
    const stage = createStage(host, this.game.canvas, { onLost: () => undefined }, 2);
    const scene = createSlopeScene();
    const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
    rider.group.scale.setScalar(RIDER_SCALE);
    scene.add(createGround(), rider.group);
    if (motion === undefined) rider.apply(pose, STILL);
    else scene.add(playMotion(rider, pose, motion));
    this.draw = () => stage.draw(scene, view);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      rider.dispose();
      disposeMeshes(scene);
      stage.dispose();
    });
  }

  update(): void {
    this.draw?.();
  }
}
