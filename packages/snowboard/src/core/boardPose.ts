import board from '../../blender/scripts/board.json' with { type: 'json' };

export type Point = { x: number; y: number; z: number };

export type BoardPose = { position: Point; yaw: number; pitch: number };

export const BINDING_HEIGHT: { front: number; rear: number } = board.bindingHeight;

const MEAN_BINDING_HEIGHT = (BINDING_HEIGHT.front + BINDING_HEIGHT.rear) / 2;

export function boardPose(backFoot: Point, frontFoot: Point): BoardPose {
  const dx = frontFoot.x - backFoot.x;
  const dz = frontFoot.z - backFoot.z;
  const spread = Math.hypot(dx, dz);
  const rise = frontFoot.y - BINDING_HEIGHT.front - (backFoot.y - BINDING_HEIGHT.rear);
  const pitch = Math.atan2(rise, spread);
  const lean = MEAN_BINDING_HEIGHT * Math.sin(pitch);
  return {
    position: {
      x: (backFoot.x + frontFoot.x) / 2 + (spread > 0 ? (dx / spread) * lean : 0),
      y: (backFoot.y + frontFoot.y) / 2 - MEAN_BINDING_HEIGHT * Math.cos(pitch),
      z: (backFoot.z + frontFoot.z) / 2 + (spread > 0 ? (dz / spread) * lean : 0),
    },
    yaw: Math.atan2(-dz, dx),
    pitch,
  };
}
