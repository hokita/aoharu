const BOARD_HALF_LENGTH = 0.85;
const RIDER_HALF_HEIGHT = 1.05;

export function cameraDistance(aspect: number, fovDegrees: number): number {
  const halfFov = Math.tan(((fovDegrees / 2) * Math.PI) / 180);
  const forHeight = RIDER_HALF_HEIGHT / halfFov;
  const forWidth = BOARD_HALF_LENGTH / (halfFov * aspect);
  return Math.max(forHeight, forWidth);
}
