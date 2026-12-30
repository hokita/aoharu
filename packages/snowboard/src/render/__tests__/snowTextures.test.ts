import {
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  NoColorSpace,
  ShaderLib,
  SRGBColorSpace,
} from 'three';
import { describe, expect, it } from 'vitest';

import { SNOW_FADE, snowFadeMaterial, snowMaps, withSnowFade } from '../snowTextures.ts';

const lambertLike = ShaderLib.lambert.fragmentShader;
const standardLike = ShaderLib.standard.fragmentShader;

describe('snowMaps', () => {
  it('builds a mipmapped, anisotropic sRGB albedo and a linear normal map, one tile per metre', () => {
    const { map, normalMap } = snowMaps({ across: 24, along: 280 });
    for (const texture of [map, normalMap]) {
      expect(texture.generateMipmaps).toBe(true);
      expect(texture.minFilter).toBe(LinearMipmapLinearFilter);
      expect(texture.magFilter).toBe(LinearFilter);
      expect(texture.anisotropy).toBeGreaterThanOrEqual(8);
      expect(texture.repeat.toArray()).toEqual([24, 280]);
    }
    expect(map.colorSpace).toBe(SRGBColorSpace);
    expect(normalMap.colorSpace).toBe(NoColorSpace);
  });

  it('keeps the albedo pale: grooves only slightly lilac', () => {
    const { map } = snowMaps({ across: 1, along: 1 });
    const data = map.image.data;
    if (!(data instanceof Uint8Array)) throw new Error('expected byte data');
    let darkest = 255;
    for (let i = 0; i < data.length; i += 4) darkest = Math.min(darkest, data[i] ?? 255);
    expect(darkest).toBeGreaterThan(0xb0);
  });
});

describe('withSnowFade', () => {
  it('flattens the normal map between the fade distances', () => {
    for (const source of [lambertLike, standardLike]) {
      const { fragmentShader } = withSnowFade(source, null);
      expect(fragmentShader).not.toContain('#include <normal_fragment_maps>');
      expect(fragmentShader).toContain('mapN.xy *= normalScale * (1.0 - snowFar);');
      expect(fragmentShader.indexOf('float snowFar')).toBeLessThan(
        fragmentShader.indexOf('(1.0 - snowFar)'),
      );
    }
    const { fragmentShader } = withSnowFade(lambertLike, null);
    expect(fragmentShader).toContain(
      `smoothstep(${SNOW_FADE.near.toFixed(1)}, ${SNOW_FADE.far.toFixed(1)}, length(vViewPosition))`,
    );
    expect(fragmentShader).toContain('mapN.xy *= normalScale * (1.0 - snowFar);');
  });

  it('blends the albedo toward the average snow colour only when one is given', () => {
    expect(withSnowFade(lambertLike, null).fragmentShader).not.toContain('snowAverage');
    const faded = withSnowFade(lambertLike, new Color('#e6e9f6'));
    expect(faded.fragmentShader).toContain(
      'diffuseColor.rgb = mix(diffuseColor.rgb, snowAverage, snowFar);',
    );
    expect(faded.uniforms.snowAverage?.value).toBeInstanceOf(Color);
  });

  it('starts fading past where the rider stands and ends before the fog', () => {
    expect(SNOW_FADE.near).toBeGreaterThan(8);
    expect(SNOW_FADE.far).toBeLessThan(60);
  });
});

describe('snowFadeMaterial', () => {
  it('gives each variant its own program', () => {
    const piste = snowFadeMaterial(new MeshLambertMaterial(), 'piste', new Color('#ffffff'));
    const loose = snowFadeMaterial(new MeshLambertMaterial(), 'loose', null);
    expect(piste.customProgramCacheKey()).not.toBe(loose.customProgramCacheKey());
  });
});
