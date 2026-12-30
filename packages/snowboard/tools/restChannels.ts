import type { Accessor, AnimationChannel, AnimationSampler, Document } from '@gltf-transform/core';

const TOLERANCE = 1e-4;

function restValue(channel: AnimationChannel): number[] | null {
  const node = channel.getTargetNode();
  const path = channel.getTargetPath();
  if (!node) return null;
  if (path === 'translation') return node.getTranslation();
  if (path === 'rotation') return node.getRotation();
  if (path === 'scale') return node.getScale();
  return null;
}

function onlyRepeatsRest(channel: AnimationChannel): boolean {
  const rest = restValue(channel);
  const values = channel.getSampler()?.getOutput()?.getArray();
  if (!rest || !values) return false;
  return Array.from(values).every(
    (value, index) => Math.abs(value - rest[index % rest.length]) <= TOLERANCE,
  );
}

function disposeIfUnused(accessor: Accessor | null): void {
  if (accessor?.listParents().every((parent) => parent.propertyType === 'Root')) {
    accessor.dispose();
  }
}

function stillUsed(sampler: AnimationSampler): boolean {
  return sampler.listParents().some((parent) => parent.propertyType === 'AnimationChannel');
}

export function dropRestChannels(document: Document): void {
  for (const animation of document.getRoot().listAnimations()) {
    for (const channel of animation.listChannels().filter(onlyRepeatsRest)) {
      const sampler = channel.getSampler();
      channel.dispose();
      if (!sampler || stillUsed(sampler)) continue;
      const accessors = [sampler.getInput(), sampler.getOutput()];
      sampler.dispose();
      for (const accessor of accessors) disposeIfUnused(accessor);
    }
  }
}
