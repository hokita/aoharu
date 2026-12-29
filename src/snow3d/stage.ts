import {
  type Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  type Texture,
  WebGLRenderer,
} from 'three';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { mountLayer } from './layer';
import { stageSettings } from './quality';
import type { CameraView } from './slopeLayout';
import { disposeMeshes } from './slopeProps';

export interface StageStats {
  pixelRatio: number;
  calls: number;
  triangles: number;
}

export interface Stage {
  draw(scene: Scene, view: CameraView): void;
  compile(scene: Scene, view: CameraView): void;
  bakeEnvironment(dome: Mesh): Texture;
  shadowMap: { autoUpdate: boolean };
  setPixelRatio(ratio: number): void;
  stats(): StageStats;
  dispose(): void;
}

const FAR_MARGIN = 20;

export function createStage(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
  forcedRatio?: number,
  { shadows = false } = {},
): Stage {
  const { pixelRatio, antialias } = stageSettings(window.devicePixelRatio, forcedRatio);
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias });
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = shadows;
  let ratio = pixelRatio;
  const layer = mountLayer(host, canvas, phaserCanvas, hooks);
  const camera = new PerspectiveCamera(1, 1, 0.1, VIEW_AHEAD + FAR_MARGIN);
  const aim = (view: CameraView) => {
    const size = layer.sync();
    if (size !== null) {
      renderer.setSize(size.width, size.height, false);
      camera.aspect = size.width / size.height;
    }
    camera.fov = view.fov;
    camera.position.set(...view.position);
    camera.lookAt(...view.target);
    camera.updateProjectionMatrix();
  };
  return {
    draw(scene, view) {
      aim(view);
      renderer.render(scene, camera);
    },
    compile(scene, view) {
      aim(view);
      renderer.compile(scene, camera);
    },
    bakeEnvironment(dome) {
      const baker = new PMREMGenerator(renderer);
      const environment = baker.fromScene(new Scene().add(dome)).texture;
      baker.dispose();
      disposeMeshes(dome);
      return environment;
    },
    shadowMap: renderer.shadowMap,
    setPixelRatio(next) {
      ratio = next;
      renderer.setPixelRatio(next);
    },
    stats() {
      const { calls, triangles } = renderer.info.render;
      return { pixelRatio: ratio, calls, triangles };
    },
    dispose() {
      layer.dispose();
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
