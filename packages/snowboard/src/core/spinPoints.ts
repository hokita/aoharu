const POINTS_PER_HALF_TURN = 300;
const BONUS_PER_HALF_TURN_SQUARED = 100;

export function trickPoints(halfTurns: number): number {
  return (
    POINTS_PER_HALF_TURN * halfTurns + BONUS_PER_HALF_TURN_SQUARED * halfTurns * (halfTurns - 1)
  );
}
