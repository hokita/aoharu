import type { Document, Texture } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';

export type TextureKind = 'colour' | 'crisp-colour' | 'normal' | 'data';
export type Encoder = (bytes: Uint8Array, kind: TextureKind) => Promise<Uint8Array>;

const ETC1S_QUALITY: Record<Exclude<TextureKind, 'crisp-colour'>, string> = {
  colour: '192',
  normal: '128',
  data: '128',
};
const UASTC_QUALITY = '40';
const CRISP_COLOUR_MATERIALS = new Set(['jacket']);
const KTX2 = 'image/ktx2';

export function textureKinds(document: Document): Map<Texture, TextureKind> {
  const kinds = new Map<Texture, TextureKind>();
  for (const material of document.getRoot().listMaterials()) {
    const set = (texture: Texture | null, kind: TextureKind) => {
      if (texture && !kinds.has(texture)) kinds.set(texture, kind);
    };
    set(
      material.getBaseColorTexture(),
      CRISP_COLOUR_MATERIALS.has(material.getName()) ? 'crisp-colour' : 'colour',
    );
    set(material.getEmissiveTexture(), 'colour');
    set(material.getNormalTexture(), 'normal');
    set(material.getOcclusionTexture(), 'data');
    set(material.getMetallicRoughnessTexture(), 'data');
  }
  return kinds;
}

function codecArgs(kind: TextureKind): string[] {
  return kind === 'crisp-colour'
    ? ['-uastc', '-quality', UASTC_QUALITY]
    : ['-q', ETC1S_QUALITY[kind]];
}

export function basisuArgs(input: string, output: string, kind: TextureKind): string[] {
  const linear = kind === 'colour' || kind === 'crisp-colour' ? [] : ['-linear'];
  const normal = kind === 'normal' ? ['-normal_map'] : [];
  return [
    '-ktx2',
    '-mipmap',
    ...codecArgs(kind),
    ...linear,
    ...normal,
    '-file',
    input,
    '-output_file',
    output,
  ];
}

export async function compressTextures(document: Document, encode: Encoder): Promise<void> {
  const kinds = textureKinds(document);
  for (const texture of document.getRoot().listTextures()) {
    const image = texture.getImage();
    if (!image) continue;
    texture.setImage(await encode(image, kinds.get(texture) ?? 'colour')).setMimeType(KTX2);
  }
  document.createExtension(KHRTextureBasisu).setRequired(true);
}
