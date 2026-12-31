import { describe, expect, it } from 'vitest';

import { followRig, type Rig, type RigInput, startRig } from '../camera.ts';
import { groundHeight, KICKER, segmentItems } from '../course.ts';
import { type Ride, SLOPE_GRAVITY, type Vec3 } from '../ride.ts';
import { speedFovBoost, verticalFov } from '../view.ts';

const FRAME = 1 / 60;
const KMH = 1 / 3.6;
const PHONE = 390 / 844;
const BASE = verticalFov(PHONE);
const RIDER_HEIGHT = 1.6;

const straight = (z: number, speed: number): Ride => ({
  position: { x: 0, y: groundHeight(0, z), z },
  velocity: { x: 0, y: 0, z: speed },
  heading: 0,
  air: false,
});

const input = (ride: Ride): RigInput => ({
  ride,
  landed: false,
  longAir: false,
  reduceMotion: false,
  pines: [],
  fov: BASE,
});

function onScreen(rig: Rig, point: Vec3): { x: number; y: number } {
  const forward = norm(sub(rig.target, rig.position));
  const right = norm(cross(forward, { x: 0, y: 1, z: 0 }));
  const up = cross(right, forward);
  const to = sub(point, rig.position);
  const depth = dot(to, forward);
  const half = Math.tan((rig.fov * Math.PI) / 360);
  return { x: dot(to, right) / depth / (half * PHONE), y: dot(to, up) / depth / half };
}

const sub = (a: Vec3, b: Vec3) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const norm = (v: Vec3) => {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
};

function cruise(speed: number, seconds: number): { rig: Rig; ride: Ride } {
  let ride = straight(0, speed);
  let rig = startRig(ride, [], BASE);
  for (let t = 0; t < seconds; t += FRAME) {
    ride = straight(ride.position.z + speed * FRAME, speed);
    rig = followRig(rig, input(ride), FRAME);
  }
  return { rig, ride };
}

function figure(rig: Rig, ride: Ride) {
  const feet = onScreen(rig, ride.position);
  const head = onScreen(rig, { ...ride.position, y: ride.position.y + RIDER_HEIGHT });
  return { height: head.y - feet.y, x: (head.x + feet.x) / 2, middle: (head.y + feet.y) / 2 };
}

describe('speedFovBoost', () => {
  it('adds nothing up to 20 km/h and 7 degrees from 70 km/h, rising in between', () => {
    expect(speedFovBoost(10 * KMH)).toBe(0);
    expect(speedFovBoost(20 * KMH)).toBe(0);
    expect(speedFovBoost(45 * KMH)).toBeCloseTo(3.5, 5);
    expect(speedFovBoost(70 * KMH)).toBeCloseTo(7, 5);
    expect(speedFovBoost(90 * KMH)).toBeCloseTo(7, 5);
  });
});

describe('chase framing at speed', () => {
  it('widens the view at speed while she keeps her size and stays centred', () => {
    const slow = cruise(15 * KMH, 3);
    const fast = cruise(70 * KMH, 3);
    expect(fast.rig.fov).toBeCloseTo(BASE + 7, 1);
    expect(slow.rig.fov).toBeCloseTo(BASE, 3);
    const before = figure(slow.rig, slow.ride);
    const after = figure(fast.rig, fast.ride);
    expect(after.height).toBeGreaterThanOrEqual(before.height * 0.99);
    expect(Math.abs(after.x)).toBeLessThan(0.01);
    expect(Math.abs(after.middle)).toBeLessThanOrEqual(Math.abs(before.middle) + 0.01);
  });

  it('eases the wider view in over about half a second', () => {
    let { rig, ride } = cruise(20 * KMH, 2);
    const speed = 70 * KMH;
    const at = (seconds: number) => {
      for (let t = 0; t < seconds; t += FRAME) {
        ride = straight(ride.position.z + speed * FRAME, speed);
        rig = followRig(rig, input(ride), FRAME);
      }
      return rig.fov - BASE;
    };
    expect(at(0.1)).toBeLessThan(7 * 0.6);
    expect(at(0.9)).toBeGreaterThan(7 * 0.95);
  });
});

describe('chase framing when the screen turns', () => {
  it('takes the new screen shape at once, without moving the camera', () => {
    let ride = straight(0, 10 * KMH);
    let rig = startRig(ride, [], 55);
    for (let t = 0; t < 1; t += FRAME) {
      ride = straight(ride.position.z + 10 * KMH * FRAME, 10 * KMH);
      rig = followRig(rig, { ...input(ride), fov: 55 }, FRAME);
    }
    const boom = rig.position.z - ride.position.z;
    ride = straight(ride.position.z + 10 * KMH * FRAME, 10 * KMH);
    rig = followRig(rig, input(ride), FRAME);
    expect(rig.fov).toBeCloseTo(BASE, 3);
    expect(rig.position.z - ride.position.z).toBeCloseTo(boom, 2);
  });
});

describe('chase heading in a turn', () => {
  it('leads into a steady turn so the camera stays behind her instead of trailing it', () => {
    const speed = 12;
    const yawRate = 0.6;
    let travel = 0;
    let position = { x: 0, y: 0, z: 0 };
    const now = (): Ride => ({
      position,
      velocity: { x: Math.sin(travel) * speed, y: 0, z: Math.cos(travel) * speed },
      heading: travel,
      air: false,
    });
    let rig = startRig(now(), [], BASE);
    for (let t = 0; t < 2; t += FRAME) {
      travel += yawRate * FRAME;
      position = {
        x: position.x + Math.sin(travel) * speed * FRAME,
        y: 0,
        z: position.z + Math.cos(travel) * speed * FRAME,
      };
      rig = followRig(rig, { ...input(now()), fov: 55 }, FRAME);
    }
    expect(Math.abs(rig.heading - travel)).toBeLessThan(0.03);
  });
});

describe('chase framing over a kicker', () => {
  it('keeps her and the spot she will land on in frame through the whole flight', () => {
    const kicker = segmentItems(2).kickers[0] ?? { x: 0, z: 0 };
    const lipZ = kicker.z + KICKER.length;
    let ride: Ride = {
      position: { x: kicker.x, y: groundHeight(kicker.x, lipZ - 0.01), z: lipZ },
      velocity: { x: 0, y: 4.5, z: 15 },
      heading: 0,
      air: true,
    };
    let rig = startRig(
      { ...ride, position: { ...ride.position, z: lipZ - 8 }, air: false },
      [],
      BASE,
    );
    for (let t = 0; t < 0.6; t += FRAME) {
      const z = lipZ - 8 + (t / 0.6) * 8;
      rig = followRig(rig, input(straight(z, 15)), FRAME);
    }
    const landing = landingSpot(ride);
    let frames = 0;
    while (ride.position.y > groundHeight(ride.position.x, ride.position.z) || frames === 0) {
      rig = followRig(rig, input(ride), FRAME);
      const spot = onScreen(rig, landing);
      const look = figure(rig, ride);
      expect(Math.abs(spot.y)).toBeLessThan(1);
      expect(Math.abs(spot.x)).toBeLessThan(1);
      expect(Math.abs(look.middle) + look.height / 2).toBeLessThan(1);
      ride = fly(ride);
      frames += 1;
    }
    expect(frames).toBeGreaterThan(30);
  });
});

function fly(ride: Ride): Ride {
  const velocity = {
    x: ride.velocity.x,
    y: ride.velocity.y + SLOPE_GRAVITY.y * FRAME,
    z: ride.velocity.z + SLOPE_GRAVITY.z * FRAME,
  };
  const p = ride.position;
  return {
    ...ride,
    velocity,
    position: {
      x: p.x + velocity.x * FRAME,
      y: p.y + velocity.y * FRAME,
      z: p.z + velocity.z * FRAME,
    },
  };
}

function landingSpot(start: Ride): Vec3 {
  let ride = fly(start);
  while (ride.position.y > groundHeight(ride.position.x, ride.position.z)) ride = fly(ride);
  return ride.position;
}
