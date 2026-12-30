import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { stripClip } from '../clipSource.ts';

function clipDocument(): Document {
  const document = new Document();
  const buffer = document.createBuffer();
  const texture = document
    .createTexture('base')
    .setImage(new Uint8Array(1000))
    .setMimeType('image/png');
  const material = document.createMaterial('skin').setBaseColorTexture(texture);
  const position = document
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
    .setBuffer(buffer);
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', position)
    .setMaterial(material);
  const mesh = document.createMesh('body').addPrimitive(primitive);
  const bone = document.createNode('mixamorig:Hips');
  const identity = document
    .createAccessor()
    .setType('MAT4')
    .setArray(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))
    .setBuffer(buffer);
  const skin = document.createSkin().addJoint(bone).setInverseBindMatrices(identity);
  const body = document.createNode('body').setMesh(mesh).setSkin(skin);
  document.createScene().addChild(bone).addChild(body);
  const times = document
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Float32Array([0, 1]))
    .setBuffer(buffer);
  const values = document
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([0, 0, 0, 0, 1, 0]))
    .setBuffer(buffer);
  const sampler = document.createAnimationSampler().setInput(times).setOutput(values);
  const channel = document
    .createAnimationChannel()
    .setTargetNode(bone)
    .setTargetPath('translation')
    .setSampler(sampler);
  document.createAnimation('_01a2c447').addSampler(sampler).addChannel(channel);
  return document;
}

describe('stripClip', () => {
  it('drops textures and materials but keeps the skinned mesh and the animation', async () => {
    const document = clipDocument();
    await stripClip(document);
    const root = document.getRoot();
    expect(root.listTextures()).toEqual([]);
    expect(root.listMaterials()).toEqual([]);
    expect(root.listSkins()).toHaveLength(1);
    expect(root.listMeshes()).toHaveLength(1);
    const animation = root.listAnimations()[0];
    expect(Array.from(animation?.listSamplers()[0]?.getOutput()?.getArray() ?? [])).toEqual([
      0, 0, 0, 0, 1, 0,
    ]);
  });
});
