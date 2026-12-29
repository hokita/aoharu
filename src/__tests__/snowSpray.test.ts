import { describe, expect, it } from 'vitest';

import { seeded } from '../core/snow/random';
import { initialRide, type Ride } from '../core/snow/ride';
import { SPRAY_CAPACITY, SPRAY_START, type SprayInput, stepSpray } from '../core/snow/spray';

const riding = (ride: Partial<Ride>, still = false): SprayInput => ({
  phase: 'riding',
  ride: { ...initialRide(1), z: 40, ...ride },
  still,
});

function run(input: SprayInput, ms: number, state = SPRAY_START, rand = seeded(3)) {
  let next = state;
  for (let t = 0; t < ms; t += 16) next = stepSpray(next, input, 16, rand);
  return next;
}

describe('stepSpray', () => {
  it('never holds more than 40 chips through 10 s of hard carving', () => {
    const rand = seeded(9);
    let state = SPRAY_START;
    for (let t = 0; t < 10_000; ) {
      const dt = rand() * 50;
      t += dt;
      state = stepSpray(state, riding({ vx: 7 }), dt, rand);
      expect(state.chips.length).toBeLessThanOrEqual(SPRAY_CAPACITY);
    }
  });

  it('throws no snow while the rider is in the air, and lets the chips already out fade', () => {
    const carving = run(riding({ vx: 7 }), 300);
    expect(carving.chips.length).toBeGreaterThan(0);
    const flying = riding({ vx: 7, y: 1.2, air: { vy: 2, spin: 0, armed: true, launched: true } });
    expect(run(flying, 500).chips).toEqual([]);
    const after = stepSpray(carving, flying, 16, seeded(3));
    expect(after.chips.length).toBeLessThanOrEqual(carving.chips.length);
    expect(run(flying, 2000, carving).chips).toEqual([]);
  });

  it('throws more snow in a carve than running straight', () => {
    expect(run(riding({ vx: 7 }), 500).chips.length).toBeGreaterThan(
      run(riding({ vx: 0 }), 500).chips.length,
    );
  });

  it('throws the carve spray to the side of the turn', () => {
    const right = run(riding({ vx: 7, x: 0 }), 300).chips;
    expect(right.filter((chip) => chip.x > 0).length).toBeGreaterThan(right.length / 2);
  });

  it('lets every chip land and vanish within a second once the run stops', () => {
    const carving = run(riding({ vx: 7 }), 500);
    const after = run({ ...riding({ vx: 7 }), phase: 'title' }, 1000, carving);
    expect(after.chips).toEqual([]);
  });

  it('bursts once when she crashes', () => {
    const crash = { ...riding({ crashed: true }), phase: 'result' as const };
    const first = stepSpray(SPRAY_START, crash, 16, seeded(1));
    expect(first.chips.length).toBeGreaterThanOrEqual(20);
    const again = run(crash, 2000, first);
    expect(again.chips).toEqual([]);
  });

  it('shows the full crash burst even when hard carving has filled the pool', () => {
    const carving = run(riding({ vx: 7 }), 2000);
    expect(carving.chips.length).toBeGreaterThan(SPRAY_CAPACITY - 5);
    const crash = { ...riding({ crashed: true }), phase: 'result' as const };
    const burst = stepSpray(carving, crash, 16, seeded(2));
    expect(burst.chips.length).toBeLessThanOrEqual(SPRAY_CAPACITY);
    expect(burst.chips.filter((chip) => chip.y === 0.3)).toHaveLength(30);
  });

  it('throws no snow with reduced motion, crash included', () => {
    expect(run(riding({ vx: 7 }, true), 500).chips).toEqual([]);
    const crash = { ...riding({ crashed: true }, true), phase: 'result' as const };
    expect(stepSpray(SPRAY_START, crash, 16, seeded(1)).chips).toEqual([]);
  });
});
