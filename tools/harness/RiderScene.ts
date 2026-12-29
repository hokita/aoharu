import Phaser from 'phaser';
import { PerspectiveCamera, WebGLRenderer } from 'three';
import type { PoseTarget } from '../../src/core/snow/poseTarget';
import { mountLayer } from '../../src/snow3d/layer';
import { boardTexture } from '../../src/snow3d/rider/boardGraphic';
import { buildRider } from '../../src/snow3d/rider/buildRider';
import { faceTexture } from '../../src/snow3d/rider/faceTexture';
import { RIDER_PALETTE } from '../../src/snow3d/rider/parts';
import { type CameraView, RIDER_SCALE } from '../../src/snow3d/slopeLayout';
import { createGround, createSlopeScene, disposeMeshes } from '../../src/snow3d/slopeProps';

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
    const canvas = document.createElement('canvas');
    const renderer = new WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(2);
    const layer = mountLayer(host, canvas, this.game.canvas, { onLost: () => undefined });
    const scene = createSlopeScene();
    const rider = buildRider(RIDER_PALETTE, { face: faceTexture(), board: boardTexture() });
    rider.group.scale.setScalar(RIDER_SCALE);
    rider.apply(pose, STILL);
    const ground = createGround();
    scene.add(ground, rider.group);
    const camera = new PerspectiveCamera(view.fov, 1, 0.1, 200);
    this.draw = () => {
      const size = layer.sync();
      if (size !== null) {
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
      }
      camera.position.set(...view.position);
      camera.lookAt(...view.target);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      layer.dispose();
      rider.dispose();
      disposeMeshes(scene);
      renderer.forceContextLoss();
      renderer.dispose();
    });
  }

  update(): void {
    this.draw?.();
  }
}
