import { describe, expect, it } from 'vitest';
import { AIR_CAMERA, isLongAir } from '../airCamera.ts';
import { featurePoint, KICKER, kickerHeight, segmentItems } from '../course.ts';
import { expectedAirSeconds } from '../flip.ts';
import type { Game } from '../game.ts';
import { idle, play, started, step, untilDown } from './gameSteps.ts';

function launch(rise: number): Game {
  const game = play(started(), idle, 1);
  return step(
    { ...game, ride: { ...game.ride, velocity: { ...game.ride.velocity, y: rise } } },
    idle,
  ).game;
}

describe('expected air', () => {
  it('records the air a take-off promises, from the rise at that step', () => {
    const popped = launch(6.5);
    expect(popped.run.phase).toBe('air');
    expect(popped.expectedAir).toBeCloseTo((2 * 6.5) / 9.81, 1);
  });

  it('keeps the take-off figure for the whole jump, not what is left of it', () => {
    const popped = launch(6.5);
    expect(play(popped, idle, 0.4).expectedAir).toBe(popped.expectedAir);
  });

  it('is zero on the snow', () => {
    expect(started().expectedAir).toBe(0);
    expect(untilDown(launch(6.5)).expectedAir).toBe(0);
  });

  it('counts the drop from the kicker lip, so a slow kicker jump is still long air', () => {
    const kicker = segmentItems(6).kickers[0] ?? { x: 0, z: 0, yaw: 0 };
    const lip = featurePoint(kicker, 0, KICKER.length - 0.05);
    const riding = play(started(), idle, 1);
    const atLip = {
      ...riding,
      ride: {
        ...riding.ride,
        position: { x: lip.x, y: kickerHeight(lip.x, lip.z), z: lip.z },
        velocity: { x: 0, y: 3.32, z: 10 },
      },
    };
    const popped = step(atLip, idle).game;
    expect(popped.run.phase).toBe('air');
    expect(isLongAir(popped.run.phase, popped.expectedAir)).toBe(true);
    expect(expectedAirSeconds(3.32, 0)).toBeLessThan(AIR_CAMERA.minAirSeconds);
  });
});
