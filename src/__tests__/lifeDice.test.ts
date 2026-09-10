import { describe, expect, it } from 'vitest';

import { canThrow, spinControl, TUMBLE_FLOOR_MS, throwPose } from '../ui/lifeDice';

describe('spinControl', () => {
  it('waits disabled when it is not this device turn', () => {
    expect(spinControl('disabled')).toEqual({
      label: 'サイコロを振る',
      style: 'disabled',
      enabled: false,
    });
  });

  it('offers to start the roll on this device turn', () => {
    expect(spinControl('roll')).toEqual({
      label: 'サイコロを振る',
      style: 'primary',
      enabled: true,
    });
  });

  it('offers to throw while the die is tumbling', () => {
    expect(spinControl('throw')).toEqual({
      label: 'なげる！',
      style: 'primary',
      enabled: true,
    });
  });
});

describe('canThrow', () => {
  // The bug this exists for: one press of サイコロを振る arms なげる！ on the
  // same button, and the second half of a doubled tap threw the die the
  // first half had only just picked up — no tumble to watch, and a button
  // gone grey the moment the player pressed サイコロを振る.
  it('refuses the tap that armed it', () => {
    expect(canThrow(1000, 1000)).toBe(false);
    expect(canThrow(1000, 1080)).toBe(false);
    expect(canThrow(1000, 1000 + TUMBLE_FLOOR_MS - 1)).toBe(false);
  });

  it('allows a press made after seeing the button change', () => {
    expect(canThrow(1000, 1000 + TUMBLE_FLOOR_MS)).toBe(true);
    expect(canThrow(1000, 2000)).toBe(true);
  });

  // A die still in hand after a refused write has been there a long time:
  // なげる！ must stay throwable for the retry.
  it('allows a die that has been in hand since long before', () => {
    expect(canThrow(0, 30_000)).toBe(true);
  });
});

describe('throwPose', () => {
  it('starts from rest, in hand', () => {
    const pose = throwPose(0);

    expect(pose.lift).toBeCloseTo(0);
    expect(pose.scale).toBeCloseTo(1);
  });

  it('comes to rest, face up and true size, at the end', () => {
    const pose = throwPose(1);

    expect(pose.lift).toBeCloseTo(0);
    expect(pose.angle).toBeCloseTo(0);
    expect(pose.scale).toBeCloseTo(1);
  });

  it('is airborne mid-flight', () => {
    expect(throwPose(0.5).lift).toBeGreaterThan(0);
  });

  it('never sinks below the rest point', () => {
    for (let step = 0; step <= 20; step++) {
      expect(throwPose(step / 20).lift).toBeGreaterThanOrEqual(0);
    }
  });

  it('spins on the way and unwinds by landing', () => {
    expect(throwPose(0.25).angle).not.toBeCloseTo(0);
  });

  it('clamps outside the flight window', () => {
    expect(throwPose(-0.5)).toEqual(throwPose(0));
    expect(throwPose(1.5)).toEqual(throwPose(1));
  });
});
