import {
  CanvasTexture,
  Color,
  type ColorSpace,
  DataTexture,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  SRGBColorSpace,
} from 'three';

import {
  glintAt,
  heightField,
  RIDGES_PER_TILE,
  SNOW_TILE_METERS,
  SNOW_TILE_PIXELS,
  surfaceNormals,
} from '../core/corduroy.ts';
import { SEGMENT_LENGTH } from '../core/course.ts';

const GROOVE = new Color('#bdc0e4');
const CREST = new Color('#f4f6fb');
const GROOVE_SHARPNESS = 0.6;
export const PISTE_AVERAGE = new Color('#e6e9f6');
export const SNOW_FADE = { near: 14, far: 45 };
const ANISOTROPY = 8;

export type Tiles = { across: number; along: number };

const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);

function tileTexture(data: Uint8Array, colorSpace: ColorSpace, tiles: Tiles): DataTexture {
  const texture = new DataTexture(data, SNOW_TILE_PIXELS, SNOW_TILE_PIXELS, RGBAFormat);
  texture.colorSpace = colorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = ANISOTROPY;
  texture.repeat.set(tiles.across, tiles.along);
  texture.needsUpdate = true;
  return texture;
}

function normalTexture(heights: Float32Array, tiles: Tiles): DataTexture {
  const normals = surfaceNormals(heights);
  const data = new Uint8Array(heights.length * 4);
  for (let i = 0; i < heights.length; i++) {
    const [x = 0, y = 0, z = 1] = normals.subarray(i * 3, i * 3 + 3);
    data.set([byte(x * 0.5 + 0.5), byte(y * 0.5 + 0.5), byte(z * 0.5 + 0.5), 255], i * 4);
  }
  return tileTexture(data, NoColorSpace, tiles);
}

function albedoTexture(heights: Float32Array, tiles: Tiles): DataTexture {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const h of heights) {
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  const data = new Uint8Array(heights.length * 4);
  const mixed = new Color();
  const encoded = { r: 0, g: 0, b: 0 };
  for (let i = 0; i < heights.length; i++) {
    const crest = ((heights[i] ?? low) - low) / (high - low);
    mixed.copy(GROOVE).lerp(CREST, crest ** GROOVE_SHARPNESS);
    mixed.getRGB(encoded, SRGBColorSpace);
    data.set([byte(encoded.r), byte(encoded.g), byte(encoded.b), 255], i * 4);
  }
  return tileTexture(data, SRGBColorSpace, tiles);
}

export function snowMaps(tiles: Tiles): { map: DataTexture; normalMap: DataTexture } {
  const heights = heightField(RIDGES_PER_TILE);
  return { map: albedoTexture(heights, tiles), normalMap: normalTexture(heights, tiles) };
}

export function looseSnowNormal(tiles: Tiles): DataTexture {
  return normalTexture(heightField(0), tiles);
}

export function tilesOver(across: number, along: number, tileMeters = SNOW_TILE_METERS): Tiles {
  return { across: across / tileMeters, along: along / tileMeters };
}

const glsl = (value: number) => value.toFixed(1);

const FADED_NORMAL_MAPS = ShaderChunk.normal_fragment_maps.replace(
  'mapN.xy *= normalScale;',
  'mapN.xy *= normalScale * (1.0 - snowFar);',
);

export function withSnowFade(
  fragmentShader: string,
  average: Color | null,
): { fragmentShader: string; uniforms: Record<string, IUniform> } {
  const far = `float snowFar = smoothstep(${glsl(SNOW_FADE.near)}, ${glsl(SNOW_FADE.far)}, length(vViewPosition));`;
  const blend = average ? '\ndiffuseColor.rgb = mix(diffuseColor.rgb, snowAverage, snowFar);' : '';
  return {
    fragmentShader: fragmentShader
      .replace(
        '#include <common>',
        `#include <common>${average ? '\nuniform vec3 snowAverage;' : ''}`,
      )
      .replace('#include <map_fragment>', `#include <map_fragment>\n${far}${blend}`)
      .replace('#include <normal_fragment_maps>', FADED_NORMAL_MAPS),
    uniforms: average ? { snowAverage: { value: average } } : {},
  };
}

export function snowFadeMaterial<M extends Material>(
  material: M,
  variant: string,
  average: Color | null,
): M {
  material.onBeforeCompile = (shader) => {
    const faded = withSnowFade(shader.fragmentShader, average);
    shader.fragmentShader = faded.fragmentShader;
    Object.assign(shader.uniforms, faded.uniforms);
  };
  material.customProgramCacheKey = () => `snow-fade-${variant}`;
  return material;
}

const GLINT_SIZE = 256;
const GLINT_TILES_PER_SEGMENT = 10;
const GLINT_TILE_METERS = SEGMENT_LENGTH / GLINT_TILES_PER_SEGMENT;
const MATTE = 235;
const SHINY = 20;

export function glintRoughness(across: number, along: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = GLINT_SIZE;
  canvas.height = GLINT_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const image = context.createImageData(GLINT_SIZE, GLINT_SIZE);
  for (let y = 0; y < GLINT_SIZE; y++) {
    for (let x = 0; x < GLINT_SIZE; x++) {
      const level = glintAt(x, y) ? SHINY : MATTE;
      image.data.set([level, level, level, 255], (y * GLINT_SIZE + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  const tiles = tilesOver(across, along, GLINT_TILE_METERS);
  texture.repeat.set(tiles.across, tiles.along);
  return texture;
}
