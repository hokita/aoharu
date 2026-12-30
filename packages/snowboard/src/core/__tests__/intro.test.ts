import { describe, expect, it } from 'vitest';

import { wrapAngle } from '../angle.ts';
import {
  INTRO_BACK,
  introView,
  SWING_SECONDS,
  swingLevel,
  swingView,
  type View,
} from '../intro.ts';
import type { Ride, Vec3 } from '../ride.ts';
import { CHASE_BACK, chaseCamera, riderYaw } from '../view.ts';

const rider: Vec3 = { x: 4, y: 10, z: -20 };
const ride = (heading: number): Ride => ({
  position: rider,
  velocity: { x: 0, y: 0, z: 0 },
  heading,
  air: false,
});

const across = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const azimuth = (eye: Vec3) => Math.atan2(eye.x - rider.x, eye.z - rider.z);
const chest = (heading: number) => riderYaw(heading);

describe('introView', () => {
  it('stands on the side her chest faces, a little farther out than the chase so all of her shows below the start hint', () => {
    expect(INTRO_BACK).toBeGreaterThan(CHASE_BACK);
    expect(INTRO_BACK).toBeLessThan(CHASE_BACK * 1.5);
    for (const heading of [0, 0.4, -1.1]) {
      const view = introView(ride(heading));
      expect(wrapAngle(azimuth(view.position) - chest(heading))).toBeCloseTo(0, 6);
      expect(across(view.position, rider)).toBeCloseTo(INTRO_BACK, 6);
    }
  });

  it('looks at her from about her own height', () => {
    const view = introView(ride(0));
    expect(view.position.y - rider.y).toBeGreaterThan(0.8);
    expect(view.position.y - rider.y).toBeLessThan(1.8);
    expect(across(view.target, rider)).toBeLessThan(0.01);
  });
});

describe('swingLevel', () => {
  it('eases from the ready view to the chase over the swing', () => {
    expect(swingLevel(0, false)).toBe(0);
    expect(swingLevel(SWING_SECONDS / 2, false)).toBeCloseTo(0.5, 6);
    expect(swingLevel(SWING_SECONDS, false)).toBe(1);
    expect(swingLevel(SWING_SECONDS * 0.1, false)).toBeLessThan(0.05);
  });

  it('cuts straight to the chase with reduced motion', () => {
    expect(swingLevel(0, true)).toBe(1);
  });

  it('takes about a second', () => {
    expect(SWING_SECONDS).toBeCloseTo(1, 6);
  });
});

describe('swingView', () => {
  const from = introView(ride(0));
  const to: View = chaseCamera(rider, 0);

  it('starts on the ready view and ends on the chase view', () => {
    expect(swingView(from, to, rider, 0)).toEqual(from);
    const end = swingView(from, to, rider, 1);
    expect(end.position.x).toBeCloseTo(to.position.x, 6);
    expect(end.position.y).toBeCloseTo(to.position.y, 6);
    expect(end.position.z).toBeCloseTo(to.position.z, 6);
    expect(end.target).toEqual(to.target);
  });

  it('circles around her instead of cutting across', () => {
    const middle = swingView(from, to, rider, 0.5);
    expect(across(middle.position, rider)).toBeCloseTo((INTRO_BACK + CHASE_BACK) / 2, 6);
    expect(wrapAngle(azimuth(middle.position) - (-3 * Math.PI) / 4)).toBeCloseTo(0, 6);
  });

  it('keeps facing her all the way round', () => {
    const moved: Vec3 = { x: rider.x, y: rider.y - 2, z: rider.z + 8 };
    const chase: View = chaseCamera(moved, 0);
    for (let level = 0; level <= 1.0001; level += 0.05) {
      const intro = introView({ ...ride(0), position: moved });
      const view = swingView(intro, chase, moved, Math.min(level, 1));
      const look = Math.atan2(view.target.x - view.position.x, view.target.z - view.position.z);
      const toHer = Math.atan2(moved.x - view.position.x, moved.z - view.position.z);
      expect(Math.abs(wrapAngle(look - toHer))).toBeLessThan(0.02);
    }
  });

  it('turns the short way round', () => {
    for (let level = 0; level <= 1; level += 0.1) {
      const turned = Math.abs(
        wrapAngle(azimuth(swingView(from, to, rider, level).position) - azimuth(from.position)),
      );
      expect(turned).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
    }
  });
});
