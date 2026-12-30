import type { Material } from 'three';

export type Sources = { vertexShader: string; fragmentShader: string };
export type Patch = (sources: Sources) => Sources;

const patchesOf = new WeakMap<Material, Patch[]>();
const keysOf = new WeakMap<Material, string[]>();

export function patchSources(sources: Sources, patches: readonly Patch[]): Sources {
  return patches.reduce<Sources>((current, patch) => patch(current), sources);
}

export function materialPatches(material: Material): Patch[] {
  return patchesOf.get(material) ?? [];
}

export function patchedMaterial(source: Material, key: string, patch: Patch): Material {
  const patches = [...materialPatches(source), patch];
  const keys = [...(keysOf.get(source) ?? []), key];
  const material = source.clone();
  patchesOf.set(material, patches);
  keysOf.set(material, keys);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader, patchSources(shader, patches));
  };
  material.customProgramCacheKey = () => keys.join('+');
  return material;
}
