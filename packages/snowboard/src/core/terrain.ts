export const STRAIGHT_START = 40;
export const CENTRE_SWING = 8;
export const ROLLER_RISE = 0.6;

const EASE_IN = 120;
const BENDS = [
  { share: 0.68, wavelength: 240, phase: 0.4 },
  { share: 0.32, wavelength: 170, phase: 2.1 },
] as const;
const ROLLER_WAVELENGTH = 30;
const ROLLER_PHASE = 1.3;

function ease(z: number): { value: number; slope: number } {
  const t = (z - STRAIGHT_START) / EASE_IN;
  if (t <= 0) return { value: 0, slope: 0 };
  if (t >= 1) return { value: 1, slope: 0 };
  return { value: t * t * (3 - 2 * t), slope: (6 * t * (1 - t)) / EASE_IN };
}

function bend(z: number): { value: number; slope: number } {
  let value = 0;
  let slope = 0;
  for (const { share, wavelength, phase } of BENDS) {
    const k = (2 * Math.PI) / wavelength;
    value += CENTRE_SWING * share * Math.sin(k * z + phase);
    slope += CENTRE_SWING * share * k * Math.cos(k * z + phase);
  }
  return { value, slope };
}

export function centreX(z: number): number {
  return ease(z).value * bend(z).value;
}

export function centreHeading(z: number): number {
  const e = ease(z);
  const b = bend(z);
  return Math.atan(e.slope * b.value + e.value * b.slope);
}

export function rollerWave(z: number): number {
  const k = (2 * Math.PI) / ROLLER_WAVELENGTH;
  return ease(z).value * (ROLLER_RISE / 2) * Math.sin(k * z + ROLLER_PHASE);
}
