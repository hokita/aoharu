import shared from '../../blender/props/scripts/sky.json' with { type: 'json' };
import type { Vec3 } from './ride.ts';

const SUN_ELEVATION = (shared.sunElevationDegrees * Math.PI) / 180;
const SUN_AZIMUTH = (shared.sunAzimuthDegrees * Math.PI) / 180;

export const SUN_DIRECTION: Vec3 = {
  x: Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  y: Math.sin(SUN_ELEVATION),
  z: Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
};

export const SUN_INTENSITY = 3.4;

export const SKY = {
  zenith: '#2c6ccc',
  horizon: shared.horizon,
  glow: shared.glow,
  sunlight: shared.sunlight,
  snowBounce: '#b7acd9',
};
