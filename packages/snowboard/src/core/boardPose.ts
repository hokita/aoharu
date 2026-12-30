export type Point = { x: number; y: number; z: number };

export type BoardPose = { position: Point; yaw: number; pitch: number };

export const BINDING_HEIGHT = 0.15;

export function boardPose(backFoot: Point, frontFoot: Point): BoardPose {
  const dx = frontFoot.x - backFoot.x;
  const dy = frontFoot.y - backFoot.y;
  const dz = frontFoot.z - backFoot.z;
  return {
    position: {
      x: (backFoot.x + frontFoot.x) / 2,
      y: (backFoot.y + frontFoot.y) / 2 - BINDING_HEIGHT,
      z: (backFoot.z + frontFoot.z) / 2,
    },
    yaw: Math.atan2(-dz, dx),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}
