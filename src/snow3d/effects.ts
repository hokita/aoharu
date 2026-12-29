import {
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Puff } from '../core/snow/ambient';
import { type Chip, SPRAY_CAPACITY } from '../core/snow/spray';

const SNOW = 0xffffff;
const BREATH_PUFFS = 3;
const BREATH_OPACITY = 0.45;

function instanced(material: MeshLambertMaterial | MeshBasicMaterial, capacity: number) {
  const mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

export function createSpray(): InstancedMesh {
  return instanced(new MeshLambertMaterial({ color: SNOW, flatShading: true }), SPRAY_CAPACITY);
}

export function createBreath(): InstancedMesh {
  const material = new MeshBasicMaterial({
    color: SNOW,
    transparent: true,
    opacity: BREATH_OPACITY,
    depthWrite: false,
  });
  return instanced(material, BREATH_PUFFS);
}

const matrix = new Matrix4();
const turn = new Quaternion();
const position = new Vector3();
const size = new Vector3();

function place(
  mesh: InstancedMesh,
  items: readonly { at: [number, number, number]; scale: number }[],
) {
  const count = Math.min(items.length, mesh.instanceMatrix.count);
  for (let i = 0; i < count; i++) {
    const { at, scale } = items[i];
    matrix.compose(position.set(...at), turn, size.setScalar(scale));
    mesh.setMatrixAt(i, matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

export function placeSpray(mesh: InstancedMesh, chips: readonly Chip[]): void {
  place(
    mesh,
    chips.map((chip) => ({ at: [chip.x, chip.y, chip.z], scale: chip.size })),
  );
}

export function placeBreath(mesh: InstancedMesh, puffs: readonly Puff[]): void {
  place(
    mesh,
    puffs.map((puff) => ({ at: puff.offset, scale: puff.scale })),
  );
}
