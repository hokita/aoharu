import { describe, expect, it } from 'vitest';
import {
  createSpray,
  emitRide,
  GRIND_TRAIL,
  grindRate,
  type RideInput,
  type Spray,
  stepSpray,
} from '../spray.ts';

const FRAME = 1 / 60;
const full = { share: 1, plume: true };
const onRail: RideInput = {
  position: { x: 0, y: 0.5, z: 0 },
  heading: 0,
  speed: 12,
  edge: 0,
  grounded: false,
  skid: false,
  grinding: true,
};

function seeded(seed = 11) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const live = (spray: Spray) => spray.age.filter((age, i) => age < (spray.life[i] ?? 0)).length;

function slide(input: RideInput, seconds: number, share = 1): Spray {
  const spray = createSpray(400);
  const random = seeded();
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    emitRide(spray, input, FRAME, random, { ...full, share });
    stepSpray(spray, FRAME);
  }
  return spray;
}

describe('grindRate', () => {
  it('trails snow only while she grinds, more the faster she slides', () => {
    expect(grindRate(onRail)).toBeGreaterThan(0);
    expect(grindRate({ ...onRail, speed: 16 })).toBeGreaterThan(grindRate(onRail));
    expect(grindRate({ ...onRail, grinding: false })).toBe(0);
    expect(grindRate({ ...onRail, speed: 2 })).toBe(0);
  });
});

describe('grind trail', () => {
  it('keeps the trail thin: about a dozen flakes alive at 12 m/s', () => {
    const spray = slide(onRail, 2);
    expect(live(spray)).toBeGreaterThan(5);
    expect(live(spray)).toBeLessThanOrEqual(GRIND_TRAIL.maxAlive);
    expect(GRIND_TRAIL.maxAlive).toBeLessThanOrEqual(16);
  });

  it('follows the quality share like the rest of the spray', () => {
    expect(live(slide(onRail, 2, 0.5))).toBeLessThan(live(slide(onRail, 2)));
  });

  it('starts each flake at an edge of the feature, below the board, and lets it fall', () => {
    const spray = createSpray(50);
    const random = seeded();
    emitRide(spray, onRail, 0.2, random, full);
    const born = Array.from({ length: spray.next }, (_, i) => i);
    for (const i of born) {
      expect(Math.abs(spray.position[i * 3] ?? 0)).toBeCloseTo(GRIND_TRAIL.edge, 1);
      expect(spray.position[i * 3 + 1] ?? 1).toBeLessThan(onRail.position.y);
      expect(spray.velocity[i * 3 + 1] ?? 1).toBeLessThanOrEqual(0);
    }
    const sides = born.map((i) => Math.sign(spray.position[i * 3] ?? 0));
    expect(new Set(sides).size).toBe(2);
  });

  it('throws no carve spray from a rail', () => {
    const spray = createSpray(50);
    emitRide(spray, { ...onRail, edge: 1 }, 0.2, seeded(), full);
    for (let i = 0; i < spray.next; i++) {
      expect(spray.scale[i] ?? 1).toBeLessThanOrEqual(
        GRIND_TRAIL.scale.min + GRIND_TRAIL.scale.spread,
      );
    }
  });
});
