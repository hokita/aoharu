import { PerspectiveCamera, type Scene, WebGLRenderer } from 'three';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { mountLayer } from './layer';
import type { CameraView } from './slopeLayout';

export interface Stage {
  draw(scene: Scene, view: CameraView): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;
const FAR_MARGIN = 20;

export function createStage(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
  pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
): Stage {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(pixelRatio);
  const layer = mountLayer(host, canvas, phaserCanvas, hooks);
  const camera = new PerspectiveCamera(1, 1, 0.1, VIEW_AHEAD + FAR_MARGIN);
  return {
    draw(scene, view) {
      const size = layer.sync();
      if (size !== null) {
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
      }
      camera.fov = view.fov;
      camera.position.set(...view.position);
      camera.lookAt(...view.target);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    dispose() {
      layer.dispose();
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
