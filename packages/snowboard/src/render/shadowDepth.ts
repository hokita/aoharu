import { MeshDepthMaterial, type Object3D } from 'three';

export function withOwnShadowDepth(caster: Object3D): void {
  caster.customDepthMaterial ??= new MeshDepthMaterial();
}
