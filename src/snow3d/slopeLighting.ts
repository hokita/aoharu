import type { DirectionalLight, Scene } from 'three';
import { initialRide, type Ride } from '../core/snow/ride';
import { type RenderTier, renderTier } from './quality';
import type { RiderView } from './rider/buildRider';
import { applyTier, blobShown, placeSun } from './shadows';
import { chaseCamera } from './slopeLayout';
import type { Stage } from './stage';

interface FrameQuality {
  pixelRatio: number;
  shadowsOff: boolean;
}

export interface SlopeLighting {
  follow(ride: Ride, quality: FrameQuality): void;
}

export interface LitWorld {
  scene: Scene;
  sun: DirectionalLight;
}

export function stage1Lighting(stage: Stage, world: LitWorld, rider: RiderView): SlopeLighting {
  stage.shadowMap.enabled = true;
  rider.castShadows(true);
  stage.compile(world.scene, chaseCamera(initialRide(0)));
  const rig = { sun: world.sun, shadowMap: stage.shadowMap };
  let applied: RenderTier | null = null;
  return {
    follow(ride, quality) {
      const tier = renderTier(quality.pixelRatio, quality.shadowsOff);
      if (applied?.shadowMap !== tier.shadowMap) {
        applyTier(rig, tier);
        applied = tier;
      }
      placeSun(world.sun, ride);
      rider.showBlob(blobShown(ride, tier));
    },
  };
}
