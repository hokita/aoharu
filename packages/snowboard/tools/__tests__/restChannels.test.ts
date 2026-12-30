import { type Animation, Document, type Node } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { dropRestChannels } from '../restChannels.ts';

function channel(
  document: Document,
  animation: Animation,
  node: Node,
  path: 'translation' | 'rotation' | 'scale',
  values: number[],
): void {
  const buffer = document.getRoot().listBuffers()[0];
  const size = path === 'rotation' ? 4 : 3;
  const input = document
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Float32Array(values.length / size).map((_, index) => index / 30))
    .setBuffer(buffer);
  const output = document
    .createAccessor()
    .setType(size === 4 ? 'VEC4' : 'VEC3')
    .setArray(new Float32Array(values))
    .setBuffer(buffer);
  const sampler = document.createAnimationSampler().setInput(input).setOutput(output);
  animation.addSampler(sampler);
  animation.addChannel(
    document.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler),
  );
}

function riggedClip(): { document: Document; animation: Animation } {
  const document = new Document();
  document.createBuffer();
  const bone = document.createNode('Spine').setTranslation([0, 0.3, 0]);
  const animation = document.createAnimation('grab_indy');
  channel(document, animation, bone, 'translation', [0, 0.3, 0, 0, 0.3, 0]);
  channel(document, animation, bone, 'scale', [1, 1, 1, 1, 1, 1]);
  channel(document, animation, bone, 'rotation', [0, 0, 0, 1, 0, 0.38, 0, 0.92]);
  channel(document, animation, bone, 'translation', [0, 0.3, 0, 0, 0.32, 0]);
  return { document, animation };
}

describe('dropRestChannels', () => {
  it('keeps a sampler that a surviving channel still uses', () => {
    const { document, animation } = riggedClip();
    const shared = animation.listChannels()[0].getSampler();
    const moved = document.createNode('Hand').setTranslation([0.5, 0, 0]);
    animation.addChannel(
      document
        .createAnimationChannel()
        .setTargetNode(moved)
        .setTargetPath('translation')
        .setSampler(shared),
    );
    dropRestChannels(document);
    const kept = animation.listChannels().find((channel) => channel.getTargetNode() === moved);
    expect(kept?.getSampler()).toBe(shared);
    expect(kept?.getSampler()?.getOutput()).not.toBeNull();
  });

  it('drops channels that only repeat the bone rest value', () => {
    const { document, animation } = riggedClip();
    dropRestChannels(document);
    expect(animation.listChannels().map((kept) => kept.getTargetPath())).toEqual([
      'rotation',
      'translation',
    ]);
  });

  it('disposes the samplers and accessors of the dropped channels', () => {
    const { document, animation } = riggedClip();
    dropRestChannels(document);
    expect(animation.listSamplers()).toHaveLength(2);
    expect(document.getRoot().listAccessors()).toHaveLength(4);
  });

  it('keeps a moving channel whose first value is the rest value', () => {
    const { document, animation } = riggedClip();
    dropRestChannels(document);
    const translation = animation.listChannels()[1].getSampler()?.getOutput()?.getArray();
    expect(Array.from(translation ?? [])[4]).toBeCloseTo(0.32);
  });
});
