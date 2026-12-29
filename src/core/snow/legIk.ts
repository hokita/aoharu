import { add, dot, normalize, scale, sub, type Vec3 } from './vec';

const DOWN: Vec3 = [0, -1, 0];
const SIDEWAYS: Vec3 = [0, 0, 1];

function bendAxis(dir: Vec3, forward: Vec3): Vec3 {
  const perpendicular = sub(forward, scale(dir, dot(forward, dir)));
  return normalize(perpendicular, normalize(sub(SIDEWAYS, scale(dir, dot(SIDEWAYS, dir))), DOWN));
}

export function solveLeg(
  hip: Vec3,
  target: Vec3,
  length: number,
  forward: Vec3,
): { thighDir: Vec3; shinDir: Vec3 } {
  const toTarget = sub(target, hip);
  const dir = normalize(toTarget, DOWN);
  const reach = Math.min(Math.sqrt(dot(toTarget, toTarget)), 2 * length);
  const angle = Math.acos(reach / (2 * length));
  const thighDir = add(scale(dir, Math.cos(angle)), scale(bendAxis(dir, forward), Math.sin(angle)));
  const knee = add(hip, scale(thighDir, length));
  const ankle = add(hip, scale(dir, reach));
  return { thighDir, shinDir: normalize(sub(ankle, knee), dir) };
}
