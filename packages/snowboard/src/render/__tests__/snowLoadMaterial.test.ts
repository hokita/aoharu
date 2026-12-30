import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { crownFadeMaterial, withCrownFade } from '../crownFadeMaterial.ts';
import { materialPatches, patchedMaterial, patchSources } from '../shaderPatch.ts';
import { SNOW_LOAD_COLUMN_SHIFT, withSnowLoad } from '../snowLoadMaterial.ts';

const sources = {
  vertexShader: '#include <common>\n#include <uv_vertex>',
  fragmentShader: '#include <common>\n#include <clipping_planes_fragment>',
};

describe('withSnowLoad', () => {
  it('moves a laden tree onto the heaviest snow column of the branch texture', () => {
    const shader = withSnowLoad(sources);
    expect(shader.vertexShader).toContain('attribute float snowLoad;');
    expect(shader.vertexShader).toContain(SNOW_LOAD_COLUMN_SHIFT);
    expect(shader.vertexShader.indexOf(SNOW_LOAD_COLUMN_SHIFT)).toBeGreaterThan(
      shader.vertexShader.indexOf('#include <uv_vertex>'),
    );
    expect(shader.fragmentShader).toBe(sources.fragmentShader);
  });
});

describe('patchedMaterial', () => {
  it('keeps the patches a material already had and names its program after all of them', () => {
    const source = new MeshStandardMaterial();
    const material = patchedMaterial(crownFadeMaterial(source), 'snow-load', withSnowLoad);
    expect(material).not.toBe(source);
    expect(material.customProgramCacheKey()).toBe('crown-fade+snow-load');
    expect(materialPatches(material)).toEqual([withCrownFade, withSnowLoad]);
  });

  it('applies the patches in order', () => {
    const shader = patchSources(sources, [withCrownFade, withSnowLoad]);
    expect(shader.vertexShader).toContain('attribute float crownFade;');
    expect(shader.vertexShader).toContain('attribute float snowLoad;');
  });
});
