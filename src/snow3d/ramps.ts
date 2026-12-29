import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Shape,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Ramp } from '../core/snow/ramps';
import { RAMP_HEIGHT, RAMP_LENGTH, RAMP_WIDTH } from '../core/snow/tuning';

export const RAMP_CAPACITY = 8;
const PACKED_SNOW = 0xdcebf7;
const LIP = 0xf2667a;
const PROFILE_STEPS = 8;
const LIP_BAND = { height: 0.12, depth: 0.3 };

function painted(geometry: BufferGeometry, hex: number): BufferGeometry {
  const { r, g, b } = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = Array.from({ length: count }, () => [r, g, b]).flat();
  return geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
}

function wedge(): BufferGeometry {
  const profile = new Shape().moveTo(0, 0);
  for (let step = 1; step <= PROFILE_STEPS; step++) {
    const along = step / PROFILE_STEPS;
    profile.lineTo(along * RAMP_LENGTH, RAMP_HEIGHT * along ** 2);
  }
  profile.lineTo(RAMP_LENGTH, 0).closePath();
  return new ExtrudeGeometry(profile, { depth: RAMP_WIDTH, bevelEnabled: false })
    .translate(-RAMP_LENGTH, 0, -RAMP_WIDTH / 2)
    .rotateY(Math.PI / 2);
}

function lipBand(): BufferGeometry {
  return new BoxGeometry(RAMP_WIDTH, LIP_BAND.height, LIP_BAND.depth)
    .translate(0, RAMP_HEIGHT - LIP_BAND.height / 4, LIP_BAND.depth / 2)
    .toNonIndexed();
}

export function createRamps(): InstancedMesh {
  const geometry = mergeGeometries([painted(wedge(), PACKED_SNOW), painted(lipBand(), LIP)]);
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new InstancedMesh(geometry, material, RAMP_CAPACITY);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

const at = new Matrix4();

export function placeRamps(mesh: InstancedMesh, ramps: readonly Ramp[]): void {
  const count = Math.min(ramps.length, RAMP_CAPACITY);
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, at.makeTranslation(ramps[i].x, 0, -ramps[i].z));
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}
