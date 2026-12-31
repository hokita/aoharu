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

  it('drops each flake off the board tail, just above the feature, to either side', () => {
    const spray = createSpray(50);
    const random = seeded();
    emitRide(spray, onRail, 0.2, random, full);
    const born = Array.from({ length: spray.next }, (_, i) => i);
    expect(born.length).toBeGreaterThan(1);
    for (const i of born) {
      expect(spray.position[i * 3 + 2] ?? 0).toBeCloseTo(-GRIND_TRAIL.tail, 5);
      expect(spray.position[i * 3 + 1] ?? 0).toBeGreaterThan(onRail.position.y);
      expect(Math.abs(spray.position[i * 3] ?? 1)).toBeLessThanOrEqual(GRIND_TRAIL.edge + 1e-6);
      const side = Math.sign(spray.position[i * 3] ?? 0);
      expect(Math.sign(spray.velocity[i * 3] ?? 0)).toBe(side);
    }
    const sides = born.map((i) => Math.sign(spray.position[i * 3] ?? 0));
    expect(new Set(sides).size).toBe(2);
  });

  it('keeps each flake trailing close behind her as she slides, not left behind the camera', () => {
    const spray = createSpray(100);
    const random = seeded();
    let z = 0;
    for (let t = 0; t < 1 - 1e-9; t += FRAME) {
      emitRide(spray, { ...onRail, position: { ...onRail.position, z } }, FRAME, random, full);
      stepSpray(spray, FRAME);
      z += onRail.speed * FRAME;
    }
    const alive = [...spray.life.keys()].filter((i) => (spray.age[i] ?? 1) < (spray.life[i] ?? 0));
    expect(alive.length).toBeGreaterThan(5);
    for (const i of alive) {
      const behind = z - GRIND_TRAIL.tail - (spray.position[i * 3 + 2] ?? 0);
      expect(behind).toBeGreaterThan(-0.3);
      expect(behind).toBeLessThan(2.5);
    }
  });

  it('lets each flake fall back below where it was shed', () => {
    const spray = createSpray(50);
    emitRide(spray, onRail, 0.05, seeded(), full);
    const born = spray.position[1] ?? 0;
    for (let t = 0; t < 0.4; t += FRAME) stepSpray(spray, FRAME);
    expect(spray.position[1] ?? 1).toBeLessThan(born);
  });

  it('makes flakes big enough to see from the chase camera', () => {
    expect(GRIND_TRAIL.scale.min).toBeGreaterThanOrEqual(0.5);
  });

  it('shades grind flakes so they read against white snow, and leaves other spray white', () => {
    const grind = createSpray(50);
    emitRide(grind, onRail, 0.2, seeded(), full);
    for (let i = 0; i < grind.next; i++) {
      expect(grind.shade[i]).toBeCloseTo(GRIND_TRAIL.shade, 5);
    }
    expect(GRIND_TRAIL.shade).toBeGreaterThan(0.5);
    expect(GRIND_TRAIL.shade).toBeLessThan(0.9);
    const carve = createSpray(50);
    emitRide(carve, { ...onRail, grinding: false, grounded: true, edge: 1 }, 0.2, seeded(), full);
    expect(carve.next).toBeGreaterThan(0);
    for (let i = 0; i < carve.next; i++) expect(carve.shade[i]).toBe(1);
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
