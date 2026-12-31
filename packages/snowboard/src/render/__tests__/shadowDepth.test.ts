import { BoxGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshDepthMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { withOwnShadowDepth } from '../shadowDepth.ts';

describe('withOwnShadowDepth', () => {
  it('gives each shadow caster its own depth material, so the shadow pass keeps one program per caster instead of switching every draw', () => {
    const plain = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const instanced = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);

    withOwnShadowDepth(plain);
    withOwnShadowDepth(instanced);

    expect(plain.customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(instanced.customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(plain.customDepthMaterial).not.toBe(instanced.customDepthMaterial);
  });

  it('keeps a depth material the caster already has', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const own = new MeshDepthMaterial();
    mesh.customDepthMaterial = own;
    withOwnShadowDepth(mesh);
    expect(mesh.customDepthMaterial).toBe(own);
  });
});
