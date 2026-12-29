export const SLOPE_RADIANS = (12 * Math.PI) / 180;

export function Slope() {
  return (
    <mesh rotation-x={-Math.PI / 2 + SLOPE_RADIANS} receiveShadow>
      <planeGeometry args={[60, 60]} />
      <meshToonMaterial color="#eef4fa" />
    </mesh>
  );
}
