import shared from '../../blender/props/scripts/sky.json' with { type: 'json' };
import type { Vec3 } from './ride.ts';

const SUN_ELEVATION = (shared.sunElevationDegrees * Math.PI) / 180;
const SUN_AZIMUTH = (shared.sunAzimuthDegrees * Math.PI) / 180;

export const SUN_DIRECTION: Vec3 = {
  x: Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  y: Math.sin(SUN_ELEVATION),
  z: Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
};

export const SKY = {
  zenith: '#1f55c0',
  horizon: shared.horizon,
  glow: shared.glow,
  sunlight: '#ffe6c7',
  snowBounce: '#b7acd9',
};
