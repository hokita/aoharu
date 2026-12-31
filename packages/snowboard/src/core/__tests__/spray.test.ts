import { describe, expect, it } from 'vitest';
import { TIERS } from '../quality.ts';
import { SLOPE_GRAVITY } from '../ride.ts';
import {
  brakeRate,
  CHUNK_FRAMES,
  createSpray,
  emitLanding,
  emitRide,
  LANDING_PUFFS,
  PLUME_SPEED,
  puffOpacity,
  puffSize,
  type RideInput,
  sprayRate,
  stepSpray,
} from '../spray.ts';

const steady = () => 0.5;
const origin = { x: 0, y: 0, z: 0 };
const full = { share: 1, plume: true };

function seeded(seed = 7) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function ride(overrides: Partial<RideInput>): RideInput {
  return {
    position: origin,
    heading: 0,
    speed: 12,
    edge: 0,
    grounded: true,
    skid: false,
    grinding: false,
    ...overrides,
  };
}

function puffs(spray: ReturnType<typeof createSpray>) {
  const out: { vx: number; vy: number; vz: number; scale: number; spin: number; frame: number }[] =
    [];
  for (let i = 0; i < spray.life.length; i++) {
    if ((spray.age[i] ?? 0) >= (spray.life[i] ?? 0)) continue;
    out.push({
      vx: spray.velocity[i * 3] ?? 0,
      vy: spray.velocity[i * 3 + 1] ?? 0,
      vz: spray.velocity[i * 3 + 2] ?? 0,
      scale: spray.scale[i] ?? 0,
      spin: spray.spin[i] ?? 0,
      frame: spray.frame[i] ?? 0,
    });
  }
  return out;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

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

describe('brakeRate', () => {
  it('throws snow only while skidding on the snow faster than 3 km/h, more the faster she goes', () => {
    expect(brakeRate({ speed: 10, skid: false, grounded: true })).toBe(0);
    expect(brakeRate({ speed: 10, skid: true, grounded: false })).toBe(0);
    expect(brakeRate({ speed: 2.9 / 3.6, skid: true, grounded: true })).toBe(0);
    const slow = brakeRate({ speed: 3, skid: true, grounded: true });
    expect(slow).toBeGreaterThan(0);
    expect(brakeRate({ speed: 10, skid: true, grounded: true })).toBeGreaterThan(slow);
  });
});

describe('emitRide', () => {
  it('fans the brake spray out ahead of the board, low and to both sides', () => {
    const spray = createSpray(400);
    emitRide(spray, ride({ speed: 8, skid: true }), 0.5, seeded(), full);
    const fan = puffs(spray);
    expect(fan.length).toBeGreaterThan(10);
    expect(fan.every((p) => p.vz > 0)).toBe(true);
    expect(fan.some((p) => p.vx > 0.3)).toBe(true);
    expect(fan.some((p) => p.vx < -0.3)).toBe(true);
    expect(Math.max(...fan.map((p) => p.vy))).toBeLessThan(1.6);
  });

  it('throws carve spray higher the harder and faster she carves', () => {
    const soft = createSpray(800);
    emitRide(soft, ride({ speed: 6, edge: 0.4 }), 1, seeded(), full);
    const hard = createSpray(800);
    emitRide(hard, ride({ speed: 10, edge: 1 }), 1, seeded(), full);
    expect(mean(puffs(hard).map((p) => p.vy))).toBeGreaterThan(
      mean(puffs(soft).map((p) => p.vy)) + 0.3,
    );
  });

  it('adds a high plume above 40 km/h, only where the tier allows it', () => {
    const fast = ride({ speed: PLUME_SPEED + 1, edge: 1 });
    const high = (style: typeof full, input: RideInput) => {
      const spray = createSpray(800);
      emitRide(spray, input, 0.5, seeded(), style);
      return puffs(spray).filter((p) => p.vy > 3.2).length;
    };
    expect(PLUME_SPEED).toBeCloseTo(40 / 3.6);
    expect(high(full, fast)).toBeGreaterThan(0);
    expect(high({ share: 1, plume: false }, fast)).toBe(0);
    expect(high(full, ride({ speed: PLUME_SPEED - 1, edge: 1 }))).toBe(0);
  });

  it('sends the same share up as plume whatever the frame rate', () => {
    const share = (fps: number) => {
      const spray = createSpray(800);
      const input = ride({ speed: PLUME_SPEED + 1, edge: 0.5 });
      for (let frame = 0; frame < fps; frame++) emitRide(spray, input, 1 / fps, seeded(), full);
      const all = puffs(spray);
      return all.filter((p) => p.vy > 3.2).length / all.length;
    };
    for (const fps of [30, 60, 120]) {
      expect(share(fps)).toBeGreaterThan(0.2);
      expect(share(fps)).toBeLessThan(0.3);
    }
  });

  it('keeps both the carve spray and the brake fan when she brakes in a turn, at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const spray = createSpray(800);
      const input = ride({ speed: 4, edge: 1, skid: true });
      for (let frame = 0; frame < fps; frame++) emitRide(spray, input, 1 / fps, seeded(), full);
      const starts = Array.from({ length: spray.life.length }, (_, i) => i)
        .filter((i) => (spray.age[i] ?? 1) < (spray.life[i] ?? 0))
        .map((i) => ({ x: spray.position[i * 3] ?? 0, z: spray.position[i * 3 + 2] ?? 0 }));
      const carve = starts.filter((p) => Math.abs(p.x) > 0.1 && Math.abs(p.z) < 0.01).length;
      const brake = starts.filter((p) => p.z > 0.2).length;
      expect(carve).toBeGreaterThanOrEqual(Math.floor(sprayRate(input)) - 1);
      expect(brake).toBeGreaterThanOrEqual(Math.floor(brakeRate(input)) - 1);
    }
  });

  it('throws fewer puffs on lower tiers', () => {
    const count = (share: number) => {
      const spray = createSpray(800);
      emitRide(spray, ride({ speed: 10, edge: 1 }), 1, steady, { share, plume: false });
      return puffs(spray).length;
    };
    expect(count(0.5)).toBe(Math.floor(count(1) / 2));
  });

  it('gives every puff its own chunk shape, size and spin', () => {
    const spray = createSpray(400);
    emitRide(spray, ride({ speed: 12, edge: 1 }), 1, seeded(), full);
    const all = puffs(spray);
    expect(new Set(all.map((p) => p.frame))).toEqual(
      new Set(Array.from({ length: CHUNK_FRAMES }, (_, i) => i)),
    );
    expect(Math.min(...all.map((p) => p.scale))).toBeGreaterThanOrEqual(0.6);
    expect(Math.max(...all.map((p) => p.scale))).toBeLessThanOrEqual(1.3);
    expect(
      Math.max(...all.map((p) => p.scale)) - Math.min(...all.map((p) => p.scale)),
    ).toBeGreaterThan(0.4);
    expect(all.some((p) => p.spin > 0)).toBe(true);
    expect(all.some((p) => p.spin < 0)).toBe(true);
  });
});

describe('carve spray', () => {
  it('throws the snow to the outside of the turn', () => {
    const spray = createSpray(TIERS.medium.sprayPool);
    const heading = 0;
    emitRide(spray, ride({ heading, speed: 12, edge: -1 }), 0.2, steady, full);
    expect(alive(spray)).toBeGreaterThan(0);
    const right = { x: -Math.cos(heading), z: Math.sin(heading) };
    const vx = spray.velocity[0] ?? 0;
    const vz = spray.velocity[2] ?? 0;
    expect(vx * right.x + vz * right.z).toBeGreaterThan(0);
  });

  it('keeps fractions of a puff across frames so slow carves still spray', () => {
    const spray = createSpray(TIERS.medium.sprayPool);
    const input = ride({ speed: 4, edge: 0.2 });
    for (let frame = 0; frame < 60; frame++) emitRide(spray, input, 1 / 60, steady, full);
    expect(alive(spray)).toBeGreaterThan(0);
  });

  it('reuses the oldest puffs once the pool is full', () => {
    const spray = createSpray(8);
    emitRide(spray, ride({ speed: 16, edge: 1 }), 1, steady, full);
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

  it('spreads a low ring of chunks and a few slow, large dust puffs', () => {
    const spray = createSpray(400);
    emitLanding(spray, origin, 6, false, seeded());
    const all = puffs(spray);
    const dust = all.filter((p) => p.scale >= 2);
    const ring = all.filter((p) => p.scale < 2);
    expect(dust).toHaveLength(LANDING_PUFFS.dust);
    for (const p of dust) expect(Math.hypot(p.vx, p.vz)).toBeLessThan(1);
    expect(Math.max(...ring.map((p) => p.vy))).toBeLessThan(1.5);
    expect(Math.min(...ring.map((p) => Math.hypot(p.vx, p.vz)))).toBeGreaterThan(1);
  });
});

describe('stepSpray', () => {
  it('lets landing dust hang in the air while the chunks drop back to the snow', () => {
    const spray = createSpray(400);
    emitLanding(spray, origin, 6, false, seeded());
    const dust = Array.from({ length: spray.life.length }, (_, i) => i).filter(
      (i) => (spray.scale[i] ?? 0) >= 2,
    );
    const chunk = Array.from({ length: spray.life.length }, (_, i) => i).find(
      (i) => (spray.scale[i] ?? 0) > 0 && (spray.scale[i] ?? 0) < 2,
    );
    for (let t = 0; t < 0.6; t += 1 / 60) stepSpray(spray, 1 / 60);
    for (const i of dust) expect(spray.position[i * 3 + 1] ?? 0).toBeGreaterThan(0.2);
    expect(spray.position[(chunk ?? 0) * 3 + 1] ?? 0).toBeLessThan(0);
  });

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

describe('puffOpacity', () => {
  it('starts solid and fades out by the end of its life', () => {
    expect(puffOpacity(0, 1)).toBe(1);
    expect(puffOpacity(0.5, 1)).toBeGreaterThan(0.5);
    expect(puffOpacity(0.9, 1)).toBeLessThan(0.25);
    expect(puffOpacity(1, 1)).toBe(0);
  });
});
