import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import {
  applyRiderRim,
  HAIR_ATTRIBUTE,
  RIDER_RIM,
  withRiderHairVertex,
  withRiderRim,
} from '../riderRimMaterial.ts';

const FRAGMENT = '#include <common>\n#include <emissivemap_fragment>';
const VERTEX = '#include <common>\n#include <begin_vertex>';

function headGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(HAIR_ATTRIBUTE, new BufferAttribute(new Float32Array([0, 1, 1]), 1));
  return geometry;
}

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

  it('gives hair its own fill, chosen per pixel by the hair mask and even from every view', () => {
    const fragment = withRiderRim(FRAGMENT, true);
    expect(fragment).toContain('varying float vRiderHair;');
    expect(fragment).toContain('uniform float riderHairFill;');
    expect(fragment).toContain(
      'mix(riderFill * riderFacing, riderHairFill, vRiderHair) * riderOcclusion',
    );
  });

  it('keeps the one fill for every part without hair', () => {
    expect(withRiderRim(FRAGMENT)).not.toContain('vRiderHair');
  });
});

describe('withRiderHairVertex', () => {
  it('passes the hair mask of each vertex on to the fragment', () => {
    const vertex = withRiderHairVertex(VERTEX);
    expect(vertex).toContain(`attribute float ${HAIR_ATTRIBUTE};`);
    expect(vertex).toMatch(new RegExp(`#include <begin_vertex>\\nvRiderHair = ${HAIR_ATTRIBUTE};`));
  });

  it('refuses a shader without the chunks it patches', () => {
    expect(() => withRiderHairVertex('void main() {}')).toThrow(/begin_vertex/);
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

  it('compiles the hair fill only for geometry that carries the hair mask', () => {
    const root = new Object3D();
    const head = new Mesh(headGeometry(), new MeshStandardMaterial());
    const jacket = new Mesh(new BufferGeometry(), new MeshStandardMaterial());
    root.add(head, jacket);
    applyRiderRim(root);
    const key = (mesh: Mesh) =>
      mesh.material instanceof MeshStandardMaterial && mesh.material.customProgramCacheKey();
    expect(key(head)).toBe('rider-rim-hair');
    expect(key(jacket)).toBe('rider-rim');
  });

  it('leaves an already rimmed head alone when applied again', () => {
    const root = new Object3D();
    const head = new Mesh(headGeometry(), new MeshStandardMaterial());
    root.add(head);
    applyRiderRim(root);
    const first = head.material;
    applyRiderRim(root);
    expect(head.material).toBe(first);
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

  it('lifts the dark hair most in the backlit chase view with a hair fill far above the garment fill', () => {
    expect(RIDER_RIM.hairFill).toBeCloseTo(1.4, 5);
  });
});
