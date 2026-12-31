import { CanvasTexture, type Material } from 'three';

import { CHUNK_FRAMES } from '../core/spray.ts';
import { patchedMaterial, type Sources } from './shaderPatch.ts';

const OUTLINE_POINTS = 14;
const ATLAS_PIXELS = 128;
const ATLAS_COLUMNS = 2;
const FEATHER_STEPS = [1, 0.92, 0.84, 0.74, 0.62, 0.48];

export function chunkOutline(frame: number): number[] {
  return Array.from({ length: OUTLINE_POINTS }, (_, k) => {
    const angle = (k / OUTLINE_POINTS) * Math.PI * 2;
    return (
      0.72 + 0.16 * Math.sin(3 * angle + frame * 1.7) + 0.1 * Math.sin(5 * angle + frame * 2.9 + 1)
    );
  });
}

export function chunkAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_PIXELS;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const cell = ATLAS_PIXELS / ATLAS_COLUMNS;
  const reach = cell * 0.45;
  context.fillStyle = 'rgba(255,255,255,0.22)';
  for (let frame = 0; frame < CHUNK_FRAMES; frame++) {
    const cx = (frame % ATLAS_COLUMNS) * cell + cell / 2;
    const cy = ATLAS_PIXELS - (Math.floor(frame / ATLAS_COLUMNS) * cell + cell / 2);
    const outline = chunkOutline(frame);
    for (const shrink of FEATHER_STEPS) {
      context.beginPath();
      outline.forEach((radius, k) => {
        const angle = (k / OUTLINE_POINTS) * Math.PI * 2;
        const x = cx + Math.cos(angle) * radius * reach * shrink;
        const y = cy + Math.sin(angle) * radius * reach * shrink;
        if (k === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
      context.fill();
    }
  }
  return new CanvasTexture(canvas);
}

export function withSprayChunks({ vertexShader, fragmentShader }: Sources): Sources {
  return {
    vertexShader: vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float chunkFrame;\nattribute float chunkFade;\nattribute float chunkShade;\nvarying float vChunkFade;\nvarying float vChunkShade;',
      )
      .replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.5 + vec2(mod(chunkFrame, 2.0), floor(chunkFrame / 2.0)) * 0.5;\n#endif\nvChunkFade = chunkFade;\nvChunkShade = chunkShade;',
      ),
    fragmentShader: fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vChunkFade;\nvarying float vChunkShade;',
      )
      .replace(
        '#include <alphamap_fragment>',
        '#include <alphamap_fragment>\ndiffuseColor.a *= vChunkFade;\ndiffuseColor.rgb *= vChunkShade;',
      ),
  };
}

export function sprayChunkMaterial(source: Material): Material {
  return patchedMaterial(source, 'spray-chunks', withSprayChunks);
}
