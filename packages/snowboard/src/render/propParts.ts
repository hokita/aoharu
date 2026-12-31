import { BufferAttribute, type BufferGeometry, type Material, Mesh, type Object3D } from 'three';

export type PropPart = { geometry: BufferGeometry; material: Material | Material[] };

const BAKED = ['position', 'normal'];
const HOLE_ALPHA = 0.5;

function withCutHoles(material: Material): Material {
  if (!material.transparent || material.alphaTest > 0) return material;
  const cut = material.clone();
  cut.alphaTest = HOLE_ALPHA;
  cut.forceSinglePass = true;
  return cut;
}

function withFloatAttributes(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  for (const name of BAKED) {
    const attribute = geometry.getAttribute(name);
    if (!attribute || attribute.array instanceof Float32Array) continue;
    const values = new Float32Array(attribute.count * attribute.itemSize);
    for (let i = 0; i < attribute.count; i++) {
      for (let k = 0; k < attribute.itemSize; k++) {
        values[i * attribute.itemSize + k] = attribute.getComponent(i, k);
      }
    }
    geometry.setAttribute(name, new BufferAttribute(values, attribute.itemSize));
  }
  return geometry;
}

export function propParts(root: Object3D, name: string): PropPart[] {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`props.glb has no node named ${name}`);
  root.updateWorldMatrix(true, true);
  const parts: PropPart[] = [];
  node.traverse((child) => {
    if (child instanceof Mesh) {
      parts.push({
        geometry: withFloatAttributes(child.geometry).applyMatrix4(child.matrixWorld),
        material: Array.isArray(child.material)
          ? child.material.map(withCutHoles)
          : withCutHoles(child.material),
      });
    }
  });
  return parts;
}
