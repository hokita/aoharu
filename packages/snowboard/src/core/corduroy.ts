export const CORDUROY_PITCH = 0.25;
const RELIEF = 0.15;

const along = (u: number) => u - Math.floor(u);

export function grooveShade(u: number): number {
  return Math.sin(Math.PI * along(u));
}

export function ridgeNormal(u: number): { across: number; up: number } {
  const rise = RELIEF * Math.PI * Math.cos(Math.PI * along(u));
  const length = Math.hypot(rise, 1);
  return { across: -rise / length, up: 1 / length };
}

export const GLINT_DENSITY = 0.004;

export function glintAt(x: number, y: number): boolean {
  let hash = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0x100000000 < GLINT_DENSITY;
}
