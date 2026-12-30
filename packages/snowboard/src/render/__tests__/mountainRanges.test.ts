import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { rangeParts } from '../mountainRanges.ts';

function range(name: string): Mesh {
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ vertexColors: true }));
  mesh.name = name;
  return mesh;
}

describe('rangeParts', () => {
  it('draws the far range, then the near one, in their baked colours, tone mapped like the fog but untouched by scene light or fog', () => {
    const root = new Group();
    root.add(range('range_near'), range('range_far'));

    const parts = rangeParts(root);

    expect(parts.map((part) => part.name)).toEqual(['range_far', 'range_near']);
    for (const { material } of parts) {
      expect(material).toBeInstanceOf(MeshBasicMaterial);
      expect(material.vertexColors).toBe(true);
      expect(material.fog).toBe(false);
      expect(material.toneMapped).toBe(true);
    }
  });
});
