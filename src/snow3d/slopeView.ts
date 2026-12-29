import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import type { Obstacle } from '../core/snow/course';
import type { Ride } from '../core/snow/ride';
import { CARVE_SPEED } from '../core/snow/tuning';
import { SKY_COLOR } from '../gameConfig';
import { mountLayer } from './layer';
import { chaseCamera, VIEW_AHEAD, wallTrees } from './slopeLayout';
import {
  createForest,
  createGround,
  createPlaceholderRider,
  disposeMeshes,
  placeForest,
} from './slopeProps';

export interface SlopeView {
  render(ride: Ride, chunks: readonly Obstacle[][]): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;
const FOV = 55;
const FOG_NEAR = 35;
const MAX_LEAN = 0.38;
const MAX_BOARD_YAW = 0.5;

function createScene(): Scene {
  const scene = new Scene();
  scene.background = new Color(SKY_COLOR);
  scene.fog = new Fog(SKY_COLOR, FOG_NEAR, VIEW_AHEAD);
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(-4, 10, 6);
  scene.add(new HemisphereLight(0xffffff, 0xb4c8dc, 2.2), sun);
  return scene;
}

export function createSlopeView(
  host: HTMLElement,
  phaserCanvas: HTMLCanvasElement,
  hooks: { onLost(): void },
): SlopeView {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  const layer = mountLayer(host, canvas, phaserCanvas, hooks);
  const scene = createScene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, VIEW_AHEAD + 20);
  const ground = createGround();
  const forest = createForest();
  const rider = createPlaceholderRider();
  scene.add(ground, forest.foliage, forest.trunks, forest.rocks, rider);

  return {
    render(ride, chunks) {
      const size = layer.sync();
      if (size !== null) {
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
        camera.updateProjectionMatrix();
      }
      const carve = ride.vx / CARVE_SPEED;
      rider.position.set(ride.x, 0, -ride.z);
      rider.rotation.set(0, -carve * MAX_BOARD_YAW, -carve * MAX_LEAN);
      ground.position.z = -ride.z - VIEW_AHEAD / 2;
      placeForest(forest, [...chunks.flat(), ...wallTrees(ride.z)]);
      const view = chaseCamera(ride);
      camera.position.set(...view.position);
      camera.lookAt(...view.target);
      renderer.render(scene, camera);
    },
    dispose() {
      layer.dispose();
      disposeMeshes(scene);
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
