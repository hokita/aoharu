import { describe, expect, it } from 'vitest';

import { TOP_SPEED } from '../../core/ride.ts';
import { mixTargets, OPEN_CUTOFF } from '../reactions.ts';

const riding = { phase: 'riding' as const, speed: TOP_SPEED, paused: false };

describe('mixTargets', () => {
  it('plays everything open and full at top speed', () => {
    const targets = mixTargets(riding);
    expect(targets.cutoff).toBe(OPEN_CUTOFF);
    expect(targets.level).toBe(1);
    expect(Object.values(targets.layers).every((gain) => gain === 1)).toBe(true);
  });

  it('thins the hats and arp when slow, keeping the beat', () => {
    const slow = mixTargets({ ...riding, speed: 0 });
    expect(slow.layers.hats).toBeCloseTo(0.4);
    expect(slow.layers.arp).toBeCloseTo(0.4);
    expect(slow.layers.kit).toBe(1);
    expect(slow.layers.bass).toBe(1);
    expect(mixTargets({ ...riding, speed: TOP_SPEED / 2 }).layers.hats).toBeCloseTo(0.7);
  });

  it('moves the energy in steps so small speed changes leave the mix alone', () => {
    const near = mixTargets({ ...riding, speed: TOP_SPEED * 0.501 }).layers.hats;
    expect(near).toBe(mixTargets({ ...riding, speed: TOP_SPEED * 0.5 }).layers.hats);
  });

  it('caps the energy at top speed', () => {
    expect(mixTargets({ ...riding, speed: TOP_SPEED * 2 }).layers.arp).toBe(1);
  });

  it('muffles the music in the air and opens it on landing', () => {
    expect(mixTargets({ ...riding, phase: 'air' }).cutoff).toBe(1200);
    expect(mixTargets({ ...riding, phase: 'landed' }).cutoff).toBe(OPEN_CUTOFF);
  });

  it('ducks and darkens the music after a fall', () => {
    const fallen = mixTargets({ ...riding, phase: 'fallen' });
    expect(fallen.level).toBe(0.3);
    expect(fallen.cutoff).toBe(500);
  });

  it('keeps the music low and dark in the pause menu, whatever the phase', () => {
    const paused = mixTargets({ ...riding, phase: 'air', paused: true });
    expect(paused.level).toBe(0.25);
    expect(paused.cutoff).toBe(800);
  });
});
