import type { Vec3 } from './ride.ts';

const SUN_ELEVATION = (12 * Math.PI) / 180;
const SUN_AZIMUTH = (20 * Math.PI) / 180;

export const SUN_DIRECTION: Vec3 = {
  x: Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  y: Math.sin(SUN_ELEVATION),
  z: Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
};

export const SKY = {
  zenith: '#1f55c0',
  horizon: '#c9daee',
  glow: '#ffd9a8',
  sunlight: '#ffe6c7',
  snowBounce: '#b7acd9',
};
