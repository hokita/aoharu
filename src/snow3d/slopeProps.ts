import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
} from 'three';
import type { Obstacle } from '../core/snow/course';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { SKY_COLOR } from '../gameConfig';

const SNOW = 0xffffff;
const PINE = 0x2f7d4f;
const TRUNK = 0x6b4a32;
const ROCK = 0x8a96a8;
const OBSTACLE_CAPACITY = 400;
const FOG_NEAR = 35;
const GROUND_SIZE: [number, number] = [60, 260];

export interface Forest {
  foliage: InstancedMesh;
  trunks: InstancedMesh;
  rocks: InstancedMesh;
}

const faceted = (color: number) => new MeshLambertMaterial({ color, flatShading: true });

export function createGround(): Mesh {
  const geometry = new PlaneGeometry(...GROUND_SIZE).rotateX(-Math.PI / 2);
  return new Mesh(geometry, new MeshLambertMaterial({ color: SNOW }));
}

export function createForest(): Forest {
  const foliage = new ConeGeometry(0.85, 2.6, 7).translate(0, 1.85, 0);
  const trunk = new CylinderGeometry(0.14, 0.18, 0.6, 6).translate(0, 0.3, 0);
  const rock = new DodecahedronGeometry(0.8, 0);
  return {
    foliage: movingWindow(new InstancedMesh(foliage, faceted(PINE), OBSTACLE_CAPACITY)),
    trunks: movingWindow(new InstancedMesh(trunk, faceted(TRUNK), OBSTACLE_CAPACITY)),
    rocks: movingWindow(new InstancedMesh(rock, faceted(ROCK), OBSTACLE_CAPACITY)),
  };
}

function movingWindow(mesh: InstancedMesh): InstancedMesh {
  mesh.frustumCulled = false;
  return mesh;
}

function setInstances(mesh: InstancedMesh, obstacles: Obstacle[], shape: (o: Object3D) => void) {
  const dummy = new Object3D();
  const placed = obstacles.slice(0, mesh.instanceMatrix.count);
  placed.forEach((o, i) => {
    dummy.position.set(o.x, 0, -o.z);
    dummy.rotation.set(0, o.x * 7 + o.z, 0);
    dummy.scale.set(1, 1, 1);
    shape(dummy);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.count = placed.length;
  mesh.instanceMatrix.needsUpdate = true;
}

export function placeForest(forest: Forest, obstacles: readonly Obstacle[]): void {
  const trees = obstacles.filter((o) => o.kind === 'tree');
  const rocks = obstacles.filter((o) => o.kind === 'rock');
  setInstances(forest.foliage, trees, () => {});
  setInstances(forest.trunks, trees, () => {});
  setInstances(forest.rocks, rocks, (dummy) => {
    dummy.position.y = 0.2;
    dummy.scale.set(1, 0.55, 1);
  });
}

export function disposeMeshes(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) material.dispose();
  });
}

export function createSlopeScene(): Scene {
  const scene = new Scene();
  scene.background = new Color(SKY_COLOR);
  scene.fog = new Fog(SKY_COLOR, FOG_NEAR, VIEW_AHEAD);
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(-4, 10, 6);
  scene.add(new HemisphereLight(0xffffff, 0xb4c8dc, 2.2), sun);
  return scene;
}
