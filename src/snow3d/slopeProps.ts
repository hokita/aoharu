import {
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
} from 'three';
import type { Obstacle } from '../core/snow/course';

const SNOW = 0xffffff;
const PINE = 0x2f7d4f;
const TRUNK = 0x6b4a32;
const ROCK = 0x8a96a8;
const JACKET = 0x2f6fd0;
const BOARD = 0x1f2d4d;
const INK = 0x16203a;
const SHADOW_OPACITY = 0.16;
const OBSTACLE_CAPACITY = 400;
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

export function placeForest(forest: Forest, obstacles: Obstacle[]): void {
  const trees = obstacles.filter((o) => o.kind === 'tree');
  const rocks = obstacles.filter((o) => o.kind === 'rock');
  setInstances(forest.foliage, trees, () => {});
  setInstances(forest.trunks, trees, () => {});
  setInstances(forest.rocks, rocks, (dummy) => {
    dummy.position.y = 0.2;
    dummy.scale.set(1, 0.55, 1);
  });
}

export function createPlaceholderRider(): Group {
  const body = new Mesh(new CapsuleGeometry(0.26, 0.7, 3, 8), faceted(JACKET));
  body.position.y = 0.7;
  const board = new Mesh(new BoxGeometry(0.32, 0.05, 1.5), faceted(BOARD));
  board.position.y = 0.05;
  const shadowMaterial = new MeshBasicMaterial({
    color: INK,
    transparent: true,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
  });
  const shadow = new Mesh(new CircleGeometry(0.6, 16).rotateX(-Math.PI / 2), shadowMaterial);
  shadow.position.y = 0.01;
  const rider = new Group();
  rider.add(shadow, board, body);
  return rider;
}

export function disposeMeshes(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) material.dispose();
  });
}
