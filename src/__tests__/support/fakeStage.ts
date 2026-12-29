import { Mesh, type Scene } from 'three';
import type { Stage } from '../../snow3d/stage';

export interface FakeStage extends Stage {
  shadowMap: { enabled: boolean; autoUpdate: boolean };
  compiles: { shadowMapOn: boolean; materials: string[] }[];
  draws: number;
}

function materialTypes(scene: Scene): string[] {
  const types = new Set<string>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object;
    for (const one of Array.isArray(material) ? material : [material]) types.add(one.type);
  });
  return [...types].sort();
}

export function fakeStage(pixelRatio = 2): FakeStage {
  let ratio = pixelRatio;
  const stage: FakeStage = {
    shadowMap: { enabled: false, autoUpdate: true },
    compiles: [],
    draws: 0,
    draw() {
      stage.draws += 1;
    },
    compile(scene) {
      stage.compiles.push({
        shadowMapOn: stage.shadowMap.enabled,
        materials: materialTypes(scene),
      });
    },
    setPixelRatio(next) {
      ratio = next;
    },
    stats: () => ({ pixelRatio: ratio, calls: 0, triangles: 0 }),
    dispose() {
      stage.draws = -1;
    },
  };
  return stage;
}
