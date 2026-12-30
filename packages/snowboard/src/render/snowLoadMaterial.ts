import type { Material } from 'three';

import { patchedMaterial, type Sources } from './shaderPatch.ts';

export const SNOW_LOAD_COLUMN_SHIFT =
  'if (snowLoad > 0.5 && vMapUv.x < 0.5) vMapUv.x = 0.5 + fract(vMapUv.x * 4.0) * 0.25;';

export function withSnowLoad({ vertexShader, fragmentShader }: Sources): Sources {
  return {
    vertexShader: vertexShader
      .replace('#include <common>', '#include <common>\nattribute float snowLoad;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n#ifdef USE_MAP\n${SNOW_LOAD_COLUMN_SHIFT}\n#endif`,
      ),
    fragmentShader,
  };
}

export function snowLoadMaterial(source: Material): Material {
  return patchedMaterial(source, 'snow-load', withSnowLoad);
}
