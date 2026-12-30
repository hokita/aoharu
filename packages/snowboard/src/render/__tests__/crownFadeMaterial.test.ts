import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { crownFadeMaterial, withCrownFade } from '../crownFadeMaterial.ts';

describe('withCrownFade', () => {
  it('reads a per-instance fade and discards dithered fragments below it', () => {
    const shader = withCrownFade({
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <clipping_planes_fragment>',
    });
    expect(shader.vertexShader).toContain('attribute float crownFade;');
    expect(shader.vertexShader).toContain('vCrownFade = crownFade;');
    expect(shader.fragmentShader).toContain('varying float vCrownFade;');
    expect(shader.fragmentShader).toContain('discard;');
  });
});

describe('crownFadeMaterial', () => {
  it('is a copy with its own program', () => {
    const source = new MeshStandardMaterial();
    const material = crownFadeMaterial(source);
    expect(material).not.toBe(source);
    expect(material.customProgramCacheKey()).toContain('crown-fade');
  });
});
