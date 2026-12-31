import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { CHUNK_FRAMES } from '../../core/spray.ts';
import { chunkOutline, sprayChunkMaterial, withSprayChunks } from '../sprayChunkMaterial.ts';

const sources = {
  vertexShader: '#include <common>\n#include <uv_vertex>',
  fragmentShader: '#include <common>\n#include <alphamap_fragment>',
};

describe('withSprayChunks', () => {
  it('picks each puff its quarter of the chunk atlas and fades it by age', () => {
    const shader = withSprayChunks(sources);
    expect(shader.vertexShader).toContain('attribute float chunkFrame;');
    expect(shader.vertexShader).toContain('attribute float chunkFade;');
    expect(shader.vertexShader.indexOf('vMapUv = vMapUv * 0.5')).toBeGreaterThan(
      shader.vertexShader.indexOf('#include <uv_vertex>'),
    );
    expect(shader.fragmentShader).toContain('varying float vChunkFade;');
    expect(shader.fragmentShader.indexOf('diffuseColor.a *= vChunkFade;')).toBeGreaterThan(
      shader.fragmentShader.indexOf('#include <alphamap_fragment>'),
    );
  });

  it('darkens each puff by its own shade', () => {
    const shader = withSprayChunks(sources);
    expect(shader.vertexShader).toContain('attribute float chunkShade;');
    expect(shader.fragmentShader).toContain('varying float vChunkShade;');
    expect(shader.fragmentShader.indexOf('diffuseColor.rgb *= vChunkShade;')).toBeGreaterThan(
      shader.fragmentShader.indexOf('#include <alphamap_fragment>'),
    );
  });

  it('names its program so it never shares one with an unpatched material', () => {
    const material = sprayChunkMaterial(new MeshBasicMaterial());
    expect(material.customProgramCacheKey()).toBe('spray-chunks');
  });
});

describe('chunkOutline', () => {
  it('draws four different lumpy chunks that stay inside their cell', () => {
    const outlines = Array.from({ length: CHUNK_FRAMES }, (_, frame) => chunkOutline(frame));
    for (const radii of outlines) {
      expect(Math.max(...radii)).toBeLessThanOrEqual(1);
      expect(Math.min(...radii)).toBeGreaterThanOrEqual(0.45);
      expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.2);
    }
    expect(new Set(outlines.map((radii) => radii.join(','))).size).toBe(CHUNK_FRAMES);
  });
});
