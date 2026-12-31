import { describe, expect, it } from 'vitest';

import { benchInput, pilotFrame, pilotTarget } from '../benchRide.ts';
import { kickersIn, railLocal, railsNear } from '../course.ts';
import { startGame } from '../game.ts';
import { RAILS } from '../railShape.ts';
import type { Ride } from '../ride.ts';

const ride = (x: number, z: number, heading = 0): Ride => ({
  position: { x, y: 0, z },
  velocity: { x: 0, y: 0, z: 10 },
  heading,
  air: false,
});

const firstKicker = () => {
  for (let index = 0; index < 20; index++) {
    const [kicker] = kickersIn(index);
    if (kicker) return kicker;
  }
  throw new Error('the course has no kicker in its first 20 segments');
};

describe('benchInput', () => {
  it('starts the run on its first step, once', () => {
    const input = benchInput();
    expect(input.takeStart()).toBe(true);
    expect(input.takeStart()).toBe(false);
  });

  it('counts the ride time from the physics steps it steered', () => {
    const input = benchInput();
    const game = startGame();
    for (let step = 0; step < 90; step++) input.frame(game);
    expect(input.rideSeconds()).toBeCloseTo(1.5);
  });
});

const railsInFirstTwoKilometres = () => {
  const found = new Map<number, ReturnType<typeof railsNear>[number]>();
  for (let z = 0; z < 2000; z += 40) for (const rail of railsNear(z)) found.set(rail.z, rail);
  return [...found.values()];
};

describe('pilotTarget near a box or rail', () => {
  it('aims beside every box and rail whenever its aim point lies along one', () => {
    const rails = railsInFirstTwoKilometres();
    expect(rails.length).toBeGreaterThan(5);
    for (const rail of rails) {
      const { length, width } = RAILS[rail.kind];
      for (let aimZ = rail.z; aimZ <= rail.z + length; aimZ += 1) {
        const target = pilotTarget(aimZ - 10);
        expect(Math.abs(railLocal(rail, target, aimZ).across)).toBeGreaterThanOrEqual(
          width / 2 + 1,
        );
      }
    }
  });
});

describe('pilotTarget', () => {
  it('lines up with the next kicker ahead', () => {
    const kicker = firstKicker();
    expect(pilotTarget(kicker.z - 20)).toBe(kicker.x);
  });

  it('weaves either side of the fall line between kickers', () => {
    const targets = Array.from({ length: 30 }, (_, i) => pilotTarget(i));
    expect(Math.min(...targets)).toBeLessThan(-1);
    expect(Math.max(...targets)).toBeGreaterThan(1);
  });
});

describe('pilotFrame', () => {
  it('turns toward a target off to one side and the other way for the other side', () => {
    const kicker = firstKicker();
    const z = kicker.z - 20;
    expect(pilotFrame(ride(kicker.x - 6, z)).keys).toEqual(new Set(['ArrowLeft']));
    expect(pilotFrame(ride(kicker.x + 6, z)).keys).toEqual(new Set(['ArrowRight']));
  });

  it('runs straight when already headed for the target', () => {
    const kicker = firstKicker();
    expect(pilotFrame(ride(kicker.x, kicker.z - 20)).keys.size).toBe(0);
  });

  it('lets go of the keys in the air so the rider does not spin and lands straight', () => {
    const kicker = firstKicker();
    expect(pilotFrame({ ...ride(kicker.x - 6, kicker.z + 5), air: true }).keys.size).toBe(0);
  });
});
