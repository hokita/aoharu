import { type InstancedBufferAttribute, type InstancedMesh, type Material, Object3D } from 'three';
import { rollerHeight } from '../core/course.ts';
import { crownFade, type PineSpot } from '../core/crowns.ts';
import type { Size } from '../core/forest.ts';
import type { Vec3 } from '../core/ride.ts';
import { SHADOW_ONLY_LAYER } from '../core/shadow.ts';
import type { PropPart } from './propParts.ts';

export type Spot = { x: number; z: number; scale?: number; yaw?: number; size?: Size };

const placer = new Object3D();

export function instancedParts(
  parts: PropPart[],
  name: string,
  attribute: InstancedBufferAttribute,
  patch: (material: Material) => Material,
): PropPart[] {
  return parts.map(({ geometry, material }) => {
    geometry.setAttribute(name, attribute);
    return {
      geometry,
      material: Array.isArray(material) ? material.map(patch) : patch(material),
    };
  });
}

export function fadeCrowns(
  fade: InstancedBufferAttribute,
  pines: PineSpot[],
  eye: Vec3,
  rider: Vec3,
) {
  let changed = false;
  pines.forEach((pine, i) => {
    const value = crownFade(pine, eye, rider);
    if (fade.getX(i) !== value) {
      fade.setX(i, value);
      changed = true;
    }
  });
  if (changed) fade.needsUpdate = true;
}

export function fill(attribute: InstancedBufferAttribute, values: number[]) {
  values.forEach((value, i) => {
    attribute.setX(i, value);
  });
  attribute.needsUpdate = true;
}

export function place(meshes: (InstancedMesh | null)[], spots: Spot[], size: Size = [1, 1, 1]) {
  for (const mesh of meshes) {
    if (!mesh) continue;
    spots.forEach((spot, i) => {
      const scale = spot.scale ?? 1;
      const [sx, sy, sz] = spot.size ?? size;
      placer.position.set(spot.x, rollerHeight(spot.z), spot.z);
      placer.rotation.set(0, spot.yaw ?? 0, 0);
      placer.scale.set(sx * scale, sy * scale, sz * scale);
      placer.updateMatrix();
      mesh.setMatrixAt(i, placer.matrix);
    });
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
}

type LayerProps = {
  parts: PropPart[];
  count: number;
  bind: (index: number) => (mesh: InstancedMesh | null) => void;
  castShadow?: boolean;
  receiveShadow?: boolean;
  shadowOnly?: boolean;
};

export function PropLayer({
  parts,
  count,
  bind,
  castShadow = true,
  receiveShadow = false,
  shadowOnly = false,
}: LayerProps) {
  return parts.map((part, index) => (
    <instancedMesh
      key={part.geometry.uuid}
      ref={(mesh) => {
        if (mesh && shadowOnly) mesh.layers.set(SHADOW_ONLY_LAYER);
        bind(index)(mesh);
      }}
      args={[part.geometry, part.material, count]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  ));
}
