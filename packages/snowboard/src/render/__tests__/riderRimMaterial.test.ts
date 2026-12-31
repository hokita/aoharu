import { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { applyRiderRim, RIDER_RIM, withRiderRim } from '../riderRimMaterial.ts';

describe('withRiderRim', () => {
  it('adds a view-angle rim and a fill to the emissive light', () => {
    const fragment = withRiderRim('#include <common>\n#include <emissivemap_fragment>');
    expect(fragment).toContain('uniform vec3 riderRimColour;');
    expect(fragment).toMatch(/#include <emissivemap_fragment>\n.*totalEmissiveRadiance \+=/s);
    expect(fragment).toContain('vViewPosition');
  });

  it('lights the fill from the camera side, strongest where she faces the camera', () => {
    const fragment = withRiderRim('#include <common>\n#include <emissivemap_fragment>');
    expect(fragment).toContain('riderFill * riderFacing');
  });

  it('darkens the fill in the garment folds when the rider has an occlusion map', () => {
    const fragment = withRiderRim('#include <common>\n#include <emissivemap_fragment>');
    expect(fragment).toMatch(/#ifdef USE_AOMAP\n.*texture2D\( aoMap, vAoMapUv \)\.r.*\n#endif/s);
    expect(fragment).toContain('riderFill * riderFacing * riderOcclusion');
  });

  it('refuses a shader without the chunks it patches', () => {
    expect(() => withRiderRim('void main() {}')).toThrow(/emissivemap_fragment/);
  });
});

describe('applyRiderRim', () => {
  it('gives every rider mesh a rim copy of its material, compiled as its own program', () => {
    const source = new MeshStandardMaterial();
    const root = new Object3D();
    const mesh = new Mesh(undefined, source);
    root.add(mesh);
    applyRiderRim(root);
    const patched = mesh.material;
    expect(patched).not.toBe(source);
    expect(patched instanceof MeshStandardMaterial && patched.customProgramCacheKey()).toBe(
      'rider-rim',
    );
  });

  it('leaves an already rimmed rider alone when applied again', () => {
    const root = new Object3D();
    const mesh = new Mesh(undefined, new MeshStandardMaterial());
    root.add(mesh);
    applyRiderRim(root);
    const first = mesh.material;
    applyRiderRim(root);
    expect(mesh.material).toBe(first);
  });

  it('carries a strong rim for the backlit chase view, with a fill below the sun', () => {
    expect(RIDER_RIM.strength).toBeCloseTo(0.6, 5);
    expect(RIDER_RIM.fill).toBeCloseTo(0.3, 5);
  });
});
