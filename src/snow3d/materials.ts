import { type Material, type Mesh, MeshLambertMaterial, MeshStandardMaterial } from 'three';

const SNOW_ROUGHNESS = 0.85;

export interface MaterialSwitch {
  use(standard: boolean): void;
  dispose(): void;
}

function standardTwin(lambert: MeshLambertMaterial): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: lambert.color,
    map: lambert.map,
    vertexColors: lambert.vertexColors,
    flatShading: lambert.flatShading,
    roughness: SNOW_ROUGHNESS,
    metalness: 0,
  });
}

export function materialSwitch(meshes: readonly Mesh[]): MaterialSwitch {
  const pairs = meshes.map((mesh) => {
    const lambert: Material | Material[] = mesh.material;
    if (!(lambert instanceof MeshLambertMaterial)) {
      throw new Error(`${mesh.name || 'a mesh'} has no Lambert material to pair with Standard`);
    }
    return { mesh, lambert, standard: standardTwin(lambert) };
  });
  return {
    use(standard) {
      for (const pair of pairs) pair.mesh.material = standard ? pair.standard : pair.lambert;
    },
    dispose() {
      for (const { mesh, lambert, standard } of pairs) {
        (mesh.material === standard ? lambert : standard).dispose();
      }
    },
  };
}
