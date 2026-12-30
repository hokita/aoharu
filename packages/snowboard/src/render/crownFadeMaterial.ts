import type { Material } from 'three';

type Sources = { vertexShader: string; fragmentShader: string };

const DITHER = `float crownDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (crownDither > vCrownFade) discard;`;

export function withCrownFade({ vertexShader, fragmentShader }: Sources): Sources {
  return {
    vertexShader: vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float crownFade;\nvarying float vCrownFade;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrownFade = crownFade;'),
    fragmentShader: fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCrownFade;')
      .replace(
        '#include <clipping_planes_fragment>',
        `${DITHER}\n#include <clipping_planes_fragment>`,
      ),
  };
}

export function crownFadeMaterial(source: Material): Material {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader, withCrownFade(shader));
  };
  material.customProgramCacheKey = () => 'crown-fade';
  return material;
}
