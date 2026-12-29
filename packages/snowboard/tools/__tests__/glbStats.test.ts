import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { documentStats } from '../glbStats.ts';

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function riderLike(): Document {
  const document = new Document();
  const buffer = document.createBuffer();
  const position = document
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(12))
    .setBuffer(buffer);
  const indices = document
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Uint16Array([0, 1, 2, 0, 2, 3]))
    .setBuffer(buffer);
  const face = document
    .createTexture('face')
    .setMimeType('image/png')
    .setImage(pngHeader(512, 256));
  const material = document.createMaterial('palette').setBaseColorTexture(face);
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', position)
    .setIndices(indices)
    .setMaterial(material);
  const mesh = document.createMesh('rider').addPrimitive(primitive);
  const joints = ['root', 'hips', 'head'].map((name) => document.createNode(name));
  const skin = document.createSkin('rig');
  for (const joint of joints) skin.addJoint(joint);
  document.createScene().addChild(document.createNode('rider').setMesh(mesh).setSkin(skin));
  document.createAnimation('stance_idle');
  return document;
}

describe('documentStats', () => {
  it('counts what the budget limits', () => {
    expect(documentStats(riderLike(), 1234)).toEqual({
      bytes: 1234,
      triangles: 2,
      materials: 1,
      joints: 3,
      textures: [{ name: 'face', width: 512, height: 256 }],
      animations: ['stance_idle'],
    });
  });
});
