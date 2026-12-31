import { describe, expect, it } from 'vitest';

import { wrapAngle } from '../angle.ts';
import { introView, SWING_SECONDS, swingLevel, swingView, type View } from '../intro.ts';
import type { Ride, Vec3 } from '../ride.ts';
import { toWorld } from '../slope.ts';
import { CHASE_BACK, chaseCamera, riderYaw, verticalFov } from '../view.ts';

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

const HEAD = 1.6;
const DEGREES = Math.PI / 180;
const WIDE = { aspect: 880 / 560, fov: verticalFov(880 / 560) };
const DESKTOP = { aspect: 1400 / 813, fov: verticalFov(1400 / 813) };
const PHONE = { aspect: 390 / 844, fov: verticalFov(390 / 844) };
const ULTRAWIDE = { aspect: 32 / 9, fov: verticalFov(32 / 9) };
const SQUARE = { aspect: 1, fov: verticalFov(1) };
const TABLET = { aspect: 768 / 1024, fov: verticalFov(768 / 1024) };
const HINT_BOTTOM_ON_PHONE = 0.2;
const OLD_BACK = 4.4;
const HINT_RIGHT_ON_WIDE = -0.1;

type Frame = { aspect: number; fov: number };

function onScreen(view: View, frame: Frame, point: Vec3): { x: number; y: number } {
  const eye = toWorld(view.position);
  const f = norm(sub(toWorld(view.target), eye));
  const right = norm(cross(f, { x: 0, y: 1, z: 0 }));
  const up = cross(right, f);
  const p = sub(toWorld(point), eye);
  const depth = dot(p, f);
  const half = Math.tan((frame.fov * DEGREES) / 2);
  return { x: dot(p, right) / depth / (half * frame.aspect), y: dot(p, up) / depth / half };
}

const sub = (a: Vec3, b: Vec3) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const norm = (a: Vec3) => {
  const length = Math.hypot(a.x, a.y, a.z);
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};

function shot(frame: Frame, heading = 0.4) {
  const view = introView(ride(heading), frame);
  return {
    view,
    head: onScreen(view, frame, { ...rider, y: rider.y + HEAD }),
    feet: onScreen(view, frame, rider),
  };
}

describe('introView', () => {
  it('stands on the side her chest faces on any screen', () => {
    for (const frame of [WIDE, PHONE]) {
      for (const heading of [0, 0.4, -1.1]) {
        const view = introView(ride(heading), frame);
        expect(wrapAngle(azimuth(view.position) - chest(heading))).toBeCloseTo(0, 6);
      }
    }
  });

  it('on a wide screen, fills most of the height with her, right of the key list', () => {
    for (const frame of [SQUARE, WIDE, DESKTOP, ULTRAWIDE]) {
      const { head, feet } = shot(frame);
      expect(head.y).toBeLessThan(1);
      expect(feet.y).toBeGreaterThan(-1);
      expect((head.y - feet.y) / 2).toBeGreaterThan(0.7);
      expect(head.x).toBeGreaterThan(HINT_RIGHT_ON_WIDE + 0.3);
      expect(head.x).toBeLessThan(0.75);
    }
  });

  it('on a phone or a portrait tablet, fills the screen below the key list, centred', () => {
    for (const frame of [PHONE, TABLET]) {
      const { head, feet } = shot(frame);
      expect(head.y).toBeLessThan(HINT_BOTTOM_ON_PHONE);
      expect(feet.y).toBeGreaterThan(-0.97);
      expect((head.y - feet.y) / 2).toBeGreaterThan(0.45);
      expect(Math.abs(head.x)).toBeLessThan(0.1);
    }
  });

  it('comes much closer than the 4.4 m it stood back before', () => {
    for (const frame of [WIDE, PHONE, TABLET]) {
      expect(across(introView(ride(0), frame).position, rider)).toBeLessThan(OLD_BACK * 0.8);
    }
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
  const from = introView(ride(0), PHONE);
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
    expect(across(middle.position, rider)).toBeCloseTo(
      (across(from.position, rider) + CHASE_BACK) / 2,
      6,
    );
    expect(wrapAngle(azimuth(middle.position) - (-3 * Math.PI) / 4)).toBeCloseTo(0, 6);
  });

  it('keeps facing her all the way round', () => {
    const moved: Vec3 = { x: rider.x, y: rider.y - 2, z: rider.z + 8 };
    const chase: View = chaseCamera(moved, 0);
    for (let level = 0; level <= 1.0001; level += 0.05) {
      const intro = introView({ ...ride(0), position: moved }, PHONE);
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
