import { type BufferGeometry, MeshBasicMaterial, type Object3D } from 'three';

import { propParts } from './propParts.ts';

const RANGES = ['range_far', 'range_near'] as const;

export type RangePart = {
  name: (typeof RANGES)[number];
  geometry: BufferGeometry;
  material: MeshBasicMaterial;
};

export function rangeParts(root: Object3D): RangePart[] {
  return RANGES.flatMap((name) =>
    propParts(root, name).map(({ geometry }) => ({
      name,
      geometry,
      material: new MeshBasicMaterial({ vertexColors: true, fog: false }),
    })),
  );
}
