import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';

import { applyRiderLook } from '../riderLook.ts';

function rider() {
  const normalMap = new Texture();
  const aoMap = new Texture();
  const material = new MeshStandardMaterial({ normalMap, aoMap });
  const mesh = new Mesh(undefined, material);
  mesh.castShadow = true;
  const root = new Group();
  root.add(mesh);
  return { root, mesh, material, normalMap, aoMap };
}

describe('applyRiderLook', () => {
  it('stops the rider casting a shadow for noShadow and brings it back for full', () => {
    const { root, mesh } = rider();
    const saved = new Map();
    applyRiderLook(root, 'noShadow', saved);
    expect(mesh.castShadow).toBe(false);
    applyRiderLook(root, 'full', saved);
    expect(mesh.castShadow).toBe(true);
  });

  it('takes the normal and occlusion maps off for noMaps and puts the same ones back', () => {
    const { root, material, normalMap, aoMap } = rider();
    const saved = new Map();
    applyRiderLook(root, 'noMaps', saved);
    expect(material.normalMap).toBeNull();
    expect(material.aoMap).toBeNull();
    applyRiderLook(root, 'full', saved);
    expect(material.normalMap).toBe(normalMap);
    expect(material.aoMap).toBe(aoMap);
  });

  it('hides the whole rider for hidden', () => {
    const { root } = rider();
    const saved = new Map();
    applyRiderLook(root, 'hidden', saved);
    expect(root.visible).toBe(false);
    applyRiderLook(root, 'full', saved);
    expect(root.visible).toBe(true);
  });

  it('marks a material for a rebuild only when its maps change', () => {
    const { root, material } = rider();
    const saved = new Map();
    const before = material.version;
    applyRiderLook(root, 'full', saved);
    expect(material.version).toBe(before);
    applyRiderLook(root, 'noMaps', saved);
    expect(material.version).toBeGreaterThan(before);
  });
});
