import { describe, expect, it } from 'vitest';
import { TIERS } from '../quality.ts';
import { SLOPE_GRAVITY } from '../ride.ts';
import {
  createSpray,
  emitCarve,
  emitLanding,
  LANDING_PUFFS,
  puffSize,
  sprayRate,
  stepSpray,
} from '../spray.ts';

const steady = () => 0.5;
const origin = { x: 0, y: 0, z: 0 };

function alive(spray: ReturnType<typeof createSpray>): number {
  let count = 0;
  for (let i = 0; i < spray.life.length; i++)
    if ((spray.age[i] ?? 0) < (spray.life[i] ?? 0)) count++;
  return count;
}

describe('sprayRate', () => {
  it('throws no snow on a flat board, at a crawl or in the air', () => {
    expect(sprayRate({ speed: 15, edge: 0, grounded: true })).toBe(0);
    expect(sprayRate({ speed: 1, edge: 1, grounded: true })).toBe(0);
    expect(sprayRate({ speed: 15, edge: 1, grounded: false })).toBe(0);
  });

  it('throws more snow the harder and faster she carves', () => {
    const soft = sprayRate({ speed: 10, edge: 0.3, grounded: true });
    const hard = sprayRate({ speed: 10, edge: 0.9, grounded: true });
    const fast = sprayRate({ speed: 16, edge: 0.9, grounded: true });
    expect(soft).toBeGreaterThan(0);
    expect(hard).toBeGreaterThan(soft);
    expect(fast).toBeGreaterThan(hard);
  });
});

describe('emitCarve', () => {
  it('throws the snow to the outside of the turn', () => {
    const spray = createSpray(TIERS.medium.sprayPool);
    const heading = 0;
    emitCarve(
      spray,
      { position: origin, heading, speed: 12, edge: -1, grounded: true },
      0.2,
      steady,
    );
    expect(alive(spray)).toBeGreaterThan(0);
    const right = { x: -Math.cos(heading), z: Math.sin(heading) };
    const vx = spray.velocity[0] ?? 0;
    const vz = spray.velocity[2] ?? 0;
    expect(vx * right.x + vz * right.z).toBeGreaterThan(0);
  });

  it('keeps fractions of a puff across frames so slow carves still spray', () => {
    const spray = createSpray(TIERS.medium.sprayPool);
    const input = { position: origin, heading: 0, speed: 4, edge: 0.2, grounded: true };
    for (let frame = 0; frame < 60; frame++) emitCarve(spray, input, 1 / 60, steady);
    expect(alive(spray)).toBeGreaterThan(0);
  });

  it('reuses the oldest puffs once the pool is full', () => {
    const spray = createSpray(8);
    emitCarve(
      spray,
      { position: origin, heading: 0, speed: 16, edge: 1, grounded: true },
      1,
      steady,
    );
    expect(alive(spray)).toBe(8);
  });
});

describe('emitLanding', () => {
  it('bursts around the board on landing, more on harder impacts, and only a little under reduced motion', () => {
    const soft = createSpray(TIERS.medium.sprayPool);
    emitLanding(soft, origin, 2, false, steady);
    const hard = createSpray(TIERS.medium.sprayPool);
    emitLanding(hard, origin, 8, false, steady);
    const calm = createSpray(TIERS.medium.sprayPool);
    emitLanding(calm, origin, 8, true, steady);
    expect(alive(hard)).toBeGreaterThan(alive(soft));
    expect(alive(calm)).toBe(LANDING_PUFFS.reduced);
  });
});

describe('stepSpray', () => {
  it('lets puffs fall, slow down and expire', () => {
    const spray = createSpray(4);
    emitLanding(spray, origin, 4, true, steady);
    const before = { y: spray.velocity[1] ?? 0 };
    stepSpray(spray, 0.1);
    expect(spray.velocity[1] ?? 0).toBeLessThan(before.y);
    stepSpray(spray, 5);
    expect(alive(spray)).toBe(0);
  });

  it('pulls puffs with gravity in the tilted slope frame', () => {
    const spray = createSpray(1);
    spray.age[0] = 0;
    spray.life[0] = 1;
    stepSpray(spray, 0.01);
    const v = { y: spray.velocity[1] ?? 0, z: spray.velocity[2] ?? 0 };
    expect(v.z / v.y).toBeCloseTo(SLOPE_GRAVITY.z / SLOPE_GRAVITY.y, 5);
  });
});

describe('puffSize', () => {
  it('grows from nothing and shrinks back to nothing by the end of its life', () => {
    expect(puffSize(0, 1)).toBe(0);
    expect(puffSize(0.4, 1)).toBeGreaterThan(0.1);
    expect(puffSize(1, 1)).toBeCloseTo(0, 5);
    expect(puffSize(2, 1)).toBe(0);
  });
});
