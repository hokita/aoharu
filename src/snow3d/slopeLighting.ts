import type { DirectionalLight, Mesh, Scene } from 'three';
import { initialRide, type Ride } from '../core/snow/ride';
import { skyDome } from './environment';
import { materialSwitch } from './materials';
import type { RenderTier } from './quality';
import type { RiderView } from './rider/buildRider';
import { applyTier, blobShown, placeSun } from './shadows';
import { chaseCamera } from './slopeLayout';
import type { Stage } from './stage';

export interface SlopeLighting {
  follow(ride: Ride, tier: RenderTier): void;
  dispose(): void;
}

export interface LitWorld {
  scene: Scene;
  sun: DirectionalLight;
  lit: readonly Mesh[];
}

const sameTier = (a: RenderTier | null, b: RenderTier) =>
  a !== null && a.shadowMap === b.shadowMap && a.standard === b.standard;

export function stage1Lighting(stage: Stage, world: LitWorld, rider: RiderView): SlopeLighting {
  rider.castShadows(true);
  const materials = materialSwitch([...world.lit, ...rider.litMeshes]);
  world.scene.environment = stage.bakeEnvironment(skyDome());
  const opening = chaseCamera(initialRide(0));
  for (const standard of [true, false]) {
    materials.use(standard);
    stage.compile(world.scene, opening);
  }
  const rig = { sun: world.sun, shadowMap: stage.shadowMap, materials };
  let applied: RenderTier | null = null;
  return {
    follow(ride, tier) {
      placeSun(world.sun, ride);
      rider.showBlob(blobShown(ride, tier));
      if (sameTier(applied, tier)) return;
      applyTier(rig, tier);
      applied = tier;
    },
    dispose() {
      materials.dispose();
      world.scene.environment?.dispose();
    },
  };
}
