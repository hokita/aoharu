import { type Rail, railLocal, rollerHeight } from './course.ts';
import { expectedAirSeconds } from './flip.ts';
import { GRIND } from './grind.ts';
import { RAILS } from './railShape.ts';
import type { Vec3 } from './ride.ts';

export const ASSIST = { seconds: 0.25, reach: 0.6, speed: 1.5 };

const SOONEST = 1e-3;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function towardRail(rail: Rail, position: Vec3, velocity: Vec3): Vec3 | null {
  const { length, top } = RAILS[rail.kind];
  const height = position.y - rollerHeight(position.z) - top;
  if (height < 0) return null;
  const down = expectedAirSeconds(velocity.y, height);
  if (down > ASSIST.seconds) return null;
  const travel = Math.atan2(velocity.x, velocity.z);
  if (Math.abs(wrap(travel - rail.yaw)) > GRIND.lineTolerance) return null;
  const cos = Math.cos(rail.yaw);
  const sin = Math.sin(rail.yaw);
  const { across, along } = railLocal(rail, position.x, position.z);
  const landsAt = along + (velocity.x * sin + velocity.z * cos) * down;
  if (Math.abs(across) > ASSIST.reach || landsAt < 0 || landsAt >= length) return null;
  const wantedAcross = clamp(-across / Math.max(down, SOONEST), ASSIST.speed);
  const change = wantedAcross - (velocity.x * cos - velocity.z * sin);
  return { x: velocity.x + change * cos, y: velocity.y, z: velocity.z - change * sin };
}

export function railAssist(rails: Rail[], position: Vec3, velocity: Vec3): Vec3 {
  for (const rail of rails) {
    const nudged = towardRail(rail, position, velocity);
    if (nudged) return nudged;
  }
  return velocity;
}
