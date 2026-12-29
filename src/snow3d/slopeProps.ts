import {
  type BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  Scene,
} from 'three';
import type { Obstacle } from '../core/snow/course';
import { VIEW_AHEAD } from '../core/snow/tuning';
import { SKY_COLOR } from '../gameConfig';
import type { Look } from './look';
import { farTree, nearTree, plainRock, plainTree, snowyRock } from './propGeometry';
import { createSun } from './shadows';
import { bankHeight } from './snowGround';

const OBSTACLE_CAPACITY = 400;
const FOG_NEAR = 35;
const STAGE1_SUN = 0xfff3e0;
const STAGE1_SUN_INTENSITY = 2.8;
const STAGE1_SKY_INTENSITY = 0.6;
const STAGE1_ENVIRONMENT_INTENSITY = 0.6;
const STAGE1_SKY_LIGHT = 0xcfe2ff;

export const NEAR_TREES_M = 35;

export interface Forest {
  nearTrees: InstancedMesh;
  farTrees: InstancedMesh;
  rocks: InstancedMesh;
  nearMeters: number;
  rockSeat: RockSeat;
  groundAt(x: number): number;
}

interface RockSeat {
  lift: number;
  squash: number;
}

interface ForestShapes {
  nearTree: BufferGeometry;
  farTree: BufferGeometry;
  rock: BufferGeometry;
  nearMeters: number;
  rockSeat: RockSeat;
  groundAt(x: number): number;
}

const FOREST_SHAPES: Record<Look, () => ForestShapes> = {
  current: () => ({
    nearTree: plainTree(),
    farTree: plainTree(),
    rock: plainRock(),
    nearMeters: Number.POSITIVE_INFINITY,
    rockSeat: { lift: 0.2, squash: 0.55 },
    groundAt: () => 0,
  }),
  stage1: () => ({
    nearTree: nearTree(),
    farTree: farTree(),
    rock: snowyRock(),
    nearMeters: NEAR_TREES_M,
    rockSeat: { lift: 0.15, squash: 0.72 },
    groundAt: bankHeight,
  }),
};

const vertexFaceted = () => new MeshLambertMaterial({ vertexColors: true, flatShading: true });

export function createForest(look: Look): Forest {
  const shapes = FOREST_SHAPES[look]();
  const instanced = (geometry: BufferGeometry) =>
    movingWindow(new InstancedMesh(geometry, vertexFaceted(), OBSTACLE_CAPACITY));
  return {
    nearTrees: instanced(shapes.nearTree),
    farTrees: instanced(shapes.farTree),
    rocks: instanced(shapes.rock),
    nearMeters: shapes.nearMeters,
    rockSeat: shapes.rockSeat,
    groundAt: shapes.groundAt,
  };
}

function movingWindow(mesh: InstancedMesh): InstancedMesh {
  mesh.frustumCulled = false;
  return mesh;
}

function setInstances(
  mesh: InstancedMesh,
  obstacles: Obstacle[],
  groundAt: (x: number) => number,
  shape: (o: Object3D) => void,
) {
  const dummy = new Object3D();
  const placed = obstacles.slice(0, mesh.instanceMatrix.count);
  placed.forEach((o, i) => {
    dummy.position.set(o.x, groundAt(o.x), -o.z);
    dummy.rotation.set(0, o.x * 7 + o.z, 0);
    dummy.scale.set(1, 1, 1);
    shape(dummy);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.count = placed.length;
  mesh.instanceMatrix.needsUpdate = true;
}

export function placeForest(forest: Forest, obstacles: readonly Obstacle[], riderZ: number): void {
  const trees = obstacles.filter((o) => o.kind === 'tree');
  const isNear = (o: Obstacle) => o.z < riderZ + forest.nearMeters;
  const rocks = obstacles.filter((o) => o.kind === 'rock');
  const { lift, squash } = forest.rockSeat;
  const { groundAt } = forest;
  setInstances(forest.nearTrees, trees.filter(isNear), groundAt, () => {});
  setInstances(
    forest.farTrees,
    trees.filter((o) => !isNear(o)),
    groundAt,
    () => {},
  );
  setInstances(forest.rocks, rocks, groundAt, (dummy) => {
    dummy.position.y += lift;
    dummy.scale.set(1, squash, 1);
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

export interface SlopeScene {
  scene: Scene;
  sun: DirectionalLight;
}

const SNOW_BOUNCE = 0xb4c8dc;

const SLOPE_LIGHTS: Record<Look, () => { sky: HemisphereLight; sun: DirectionalLight }> = {
  current: () => {
    const sun = new DirectionalLight(0xffffff, 1.4);
    sun.position.set(-4, 10, 6);
    return { sky: new HemisphereLight(0xffffff, SNOW_BOUNCE, 2.2), sun };
  },
  stage1: () => {
    const sun = createSun();
    sun.color.set(STAGE1_SUN);
    sun.intensity = STAGE1_SUN_INTENSITY;
    return { sky: new HemisphereLight(STAGE1_SKY_LIGHT, SNOW_BOUNCE, STAGE1_SKY_INTENSITY), sun };
  },
};

export function createSlopeScene(look: Look): SlopeScene {
  const scene = new Scene();
  scene.background = new Color(SKY_COLOR);
  scene.fog = new Fog(SKY_COLOR, FOG_NEAR, VIEW_AHEAD);
  const { sky, sun } = SLOPE_LIGHTS[look]();
  scene.add(sky, sun, sun.target);
  if (look === 'stage1') scene.environmentIntensity = STAGE1_ENVIRONMENT_INTENSITY;
  return { scene, sun };
}
