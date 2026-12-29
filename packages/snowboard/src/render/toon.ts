import {
  BackSide,
  Color,
  DataTexture,
  type Material,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  type Object3D,
  RedFormat,
  SkinnedMesh,
} from 'three';

const TOON_STEPS = new Uint8Array([110, 190, 255]);
const OUTLINE_COLOUR = new Color('#1b2230');

function steppedGradient(): DataTexture {
  const texture = new DataTexture(TOON_STEPS, TOON_STEPS.length, 1, RedFormat);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function toonFrom(source: MeshStandardMaterial): MeshToonMaterial {
  return new MeshToonMaterial({
    name: source.name,
    color: source.color.clone(),
    map: source.map,
    gradientMap: steppedGradient(),
  });
}

function isMesh(object: Object3D): object is Mesh {
  return 'isMesh' in object && object.isMesh === true;
}

export function toonify(root: Object3D): void {
  const converted = new Map<Material, Material>();
  root.traverse((object) => {
    if (!isMesh(object) || !(object.material instanceof MeshStandardMaterial)) return;
    const source = object.material;
    const toon = converted.get(source) ?? toonFrom(source);
    converted.set(source, toon);
    object.material = toon;
    object.castShadow = true;
  });
}

export function outlineMaterial(width: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: OUTLINE_COLOUR, side: BackSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.outlineWidth = { value: width };
    shader.vertexShader = `uniform float outlineWidth;\n${shader.vertexShader}`.replace(
      '#include <skinning_vertex>',
      '#include <skinning_vertex>\ntransformed += normalize(objectNormal) * outlineWidth;',
    );
  };
  return material;
}

export function addOutlines(root: Object3D, width: number): SkinnedMesh[] {
  const skinned: SkinnedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof SkinnedMesh) skinned.push(object);
  });
  const material = outlineMaterial(width);
  return skinned.map((mesh) => {
    const outline = new SkinnedMesh(mesh.geometry, material);
    outline.bind(mesh.skeleton, mesh.bindMatrix);
    outline.frustumCulled = mesh.frustumCulled;
    mesh.parent?.add(outline);
    return outline;
  });
}
