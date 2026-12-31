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

  it('keeps a softer rim and fill now that the sky environment also lights the rider', () => {
    expect(RIDER_RIM.strength).toBeGreaterThan(0.2);
    expect(RIDER_RIM.strength).toBeLessThan(0.6);
    expect(RIDER_RIM.fill).toBeGreaterThan(0);
    expect(RIDER_RIM.fill).toBeLessThanOrEqual(0.2);
  });
});
