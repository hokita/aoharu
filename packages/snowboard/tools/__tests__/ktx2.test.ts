import { Document } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { describe, expect, it } from 'vitest';

import { basisuArgs, compressTextures, type TextureKind, textureKinds } from '../ktx2.ts';

function garment(document: Document, name: string) {
  const texture = (suffix: string) =>
    document
      .createTexture(`${name}_${suffix}`)
      .setMimeType('image/png')
      .setImage(new Uint8Array([1]));
  const base = texture('base');
  const normal = texture('normal');
  const orm = texture('orm');
  document
    .createMaterial(name)
    .setBaseColorTexture(base)
    .setNormalTexture(normal)
    .setOcclusionTexture(orm)
    .setMetallicRoughnessTexture(orm);
  return { base, normal, orm };
}

describe('textureKinds', () => {
  it('reads each texture as colour, normal or packed data from the slots that use it', () => {
    const document = new Document();
    const { base, normal, orm } = garment(document, 'pants');
    const kinds = textureKinds(document);
    expect(kinds.get(base)).toBe('colour');
    expect(kinds.get(normal)).toBe('normal');
    expect(kinds.get(orm)).toBe('data');
  });

  it('keeps the orange-on-blue jacket colour crisp, and only the jacket', () => {
    const document = new Document();
    const jacket = garment(document, 'jacket');
    const pants = garment(document, 'pants');
    const kinds = textureKinds(document);
    expect(kinds.get(jacket.base)).toBe('crisp-colour');
    expect(kinds.get(jacket.normal)).toBe('normal');
    expect(kinds.get(pants.base)).toBe('colour');
  });
});

describe('basisuArgs', () => {
  it('encodes colour as sRGB ETC1S with mipmaps', () => {
    const args = basisuArgs('in.png', 'out.ktx2', 'colour');
    expect(args).toEqual(
      expect.arrayContaining(['-ktx2', '-mipmap', '-file', 'in.png', '-output_file', 'out.ktx2']),
    );
    expect(args).not.toContain('-linear');
  });

  it('spends more ETC1S quality on colour, where the palette check measures, than on data', () => {
    const quality = (kind: TextureKind) => {
      const args = basisuArgs('i.png', 'o.ktx2', kind);
      return Number(args[args.indexOf('-q') + 1]);
    };
    expect(quality('colour')).toBe(192);
    expect(quality('normal')).toBe(128);
    expect(quality('data')).toBe(128);
  });

  it('encodes crisp colour as sRGB UASTC with mipmaps instead of ETC1S', () => {
    const args = basisuArgs('j.png', 'j.ktx2', 'crisp-colour');
    expect(args).toEqual(expect.arrayContaining(['-ktx2', '-mipmap', '-uastc', '-quality', '40']));
    expect(args).not.toContain('-linear');
    expect(args).not.toContain('-q');
  });

  it('keeps normals and packed data linear, and tunes normals for normal maps', () => {
    expect(basisuArgs('n.png', 'n.ktx2', 'normal')).toEqual(
      expect.arrayContaining(['-linear', '-normal_map']),
    );
    const data = basisuArgs('d.png', 'd.ktx2', 'data');
    expect(data).toContain('-linear');
    expect(data).not.toContain('-normal_map');
  });
});

describe('compressTextures', () => {
  it('swaps every texture for its KTX2 encoding and requires the basisu extension', async () => {
    const document = new Document();
    garment(document, 'pants');
    const seen: TextureKind[] = [];
    await compressTextures(document, async (_bytes, kind) => {
      seen.push(kind);
      return new Uint8Array([9, 9]);
    });
    const textures = document.getRoot().listTextures();
    expect(textures.map((t) => t.getMimeType())).toEqual([
      'image/ktx2',
      'image/ktx2',
      'image/ktx2',
    ]);
    expect(textures.map((t) => Array.from(t.getImage() ?? []))).toEqual([
      [9, 9],
      [9, 9],
      [9, 9],
    ]);
    expect(seen.sort()).toEqual(['colour', 'data', 'normal']);
    const extension = document
      .getRoot()
      .listExtensionsUsed()
      .find((e) => e.extensionName === KHRTextureBasisu.EXTENSION_NAME);
    expect(extension?.isRequired()).toBe(true);
  });
});
