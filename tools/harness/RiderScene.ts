import Phaser from 'phaser';
import type { PoseTarget } from '../../src/core/snow/poseTarget';
import { boardTexture } from '../../src/snow3d/rider/boardGraphic';
import { buildRider } from '../../src/snow3d/rider/buildRider';
import { faceTexture } from '../../src/snow3d/rider/faceTexture';
import { RIDER_PALETTE } from '../../src/snow3d/rider/parts';
import { type CameraView, RIDER_SCALE } from '../../src/snow3d/slopeLayout';
import { createGround, createSlopeScene, disposeMeshes } from '../../src/snow3d/slopeProps';
import { createStage } from '../../src/snow3d/stage';

export interface RiderShot {
  pose: PoseTarget;
  view: CameraView;
}

const STILL = { tMs: 400, dtMs: 16, still: true };

export class RiderScene extends Phaser.Scene {
  private shot: RiderShot | null = null;
  private draw: (() => void) | null = null;

  constructor() {
    super('Rider');
  }

  init(data: Partial<RiderShot>): void {
    this.shot =
      data.pose !== undefined && data.view !== undefined
        ? { pose: data.pose, view: data.view }
        : null;
  }

  create(): void {
    const host = this.game.canvas.parentElement;
    if (host === null || this.shot === null)
      throw new Error('the rider shot needs a pose, a view and a host');
    const { pose, view } = this.shot;
    const stage = createStage(host, this.game.canvas, { onLost: () => undefined }, 2);
    const scene = createSlopeScene();
    const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
    rider.group.scale.setScalar(RIDER_SCALE);
    rider.apply(pose, STILL);
    scene.add(createGround(), rider.group);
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
