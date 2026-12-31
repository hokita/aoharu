import { describe, expect, it } from 'vitest';

import { AIR_CAMERA } from '../airCamera.ts';
import { followRig, type RigInput, startRig } from '../camera.ts';
import { groundHeight, KICKER, pinesAround, segmentItems } from '../course.ts';
import { crownFade, MIN_BOOM, PINE_CLEARANCE } from '../crowns.ts';
import type { Ride, Vec3 } from '../ride.ts';
import { chaseCamera, dollyScale } from '../view.ts';

const FRAME = 1 / 60;

function ride(x: number, y: number, z: number, vx = 0, vz = 12): Ride {
  return { position: { x, y, z }, velocity: { x: vx, y: 0, z: vz }, heading: 0, air: false };
}

const calm: Omit<RigInput, 'ride'> = {
  landed: false,
  longAir: false,
  reduceMotion: false,
  pines: [],
  fov: 55,
};

function riderAngle(rig: { position: Vec3; target: Vec3 }, rider: Vec3): number {
  const look = {
    x: rig.target.x - rig.position.x,
    y: rig.target.y - rig.position.y,
    z: rig.target.z - rig.position.z,
  };
  const to = {
    x: rider.x - rig.position.x,
    y: rider.y - rig.position.y,
    z: rider.z - rig.position.z,
  };
  const cos =
    (look.x * to.x + look.y * to.y + look.z * to.z) /
    (Math.hypot(look.x, look.y, look.z) * Math.hypot(to.x, to.y, to.z));
  return Math.acos(Math.min(1, cos));
}

const LANDSCAPE_HALF_VIEW = (27.5 * Math.PI) / 180;
const VIEW_LIMIT = LANDSCAPE_HALF_VIEW - (0.5 * Math.PI) / 180;

function settle(input: RigInput, seconds: number) {
  let rig = startRig(ride(0, 0, 0), [], 55);
  for (let t = 0; t < seconds; t += FRAME) rig = followRig(rig, input, FRAME);
  return rig;
}

describe('followRig', () => {
  it('settles on the chase framing behind a rider riding straight', () => {
    const at = ride(0, 0, 0, 0, 5);
    const rig = settle({ ...calm, ride: at }, 3);
    const goal = chaseCamera(at.position, 0);
    expect(rig.position.x).toBeCloseTo(goal.position.x, 2);
    expect(rig.position.y).toBeCloseTo(goal.position.y, 2);
    expect(rig.position.z).toBeCloseTo(goal.position.z, 2);
  });

  it('keeps the chase distance at full speed instead of trailing behind', () => {
    let rig = startRig(ride(0, 0, 0), [], 55);
    for (let frame = 1; frame <= 240; frame++) {
      rig = followRig(rig, { ...calm, ride: ride(0, 0, frame * FRAME * 16.7, 0, 16.7) }, FRAME);
    }
    const riderZ = 240 * FRAME * 16.7;
    const goal = chaseCamera({ x: 0, y: 0, z: riderZ }, 0, dollyScale(55, rig.fov)).position;
    expect(rig.position.z).toBeCloseTo(goal.z, 1);
    expect(rig.position.x).toBeCloseTo(goal.x, 1);
  });

  it('lags a jump in height more than it lags a sidestep', () => {
    const start = startRig(ride(0, 0, 0), [], 55);
    const up = followRig(start, { ...calm, ride: ride(0, 1, 0) }, 0.1);
    const side = followRig(start, { ...calm, ride: ride(1, 0, 0) }, 0.1);
    const goal = chaseCamera({ x: 0, y: 0, z: 0 }, 0).position;
    expect(up.position.y - goal.y).toBeLessThan(side.position.x - goal.x);
    expect(up.position.y - goal.y).toBeGreaterThan(0);
  });

  it('turns with the direction of travel gradually, not with each flick of the board', () => {
    const start = startRig(ride(0, 0, 0), [], 55);
    const flick = { ...ride(0, 0, 0), heading: 0.6 };
    const next = followRig(start, { ...calm, ride: flick }, FRAME);
    expect(next.heading).toBeCloseTo(0, 3);
    const carving = ride(0, 0, 0, 6, 10);
    const later = followRig(start, { ...calm, ride: carving }, 0.1);
    expect(later.heading).toBeGreaterThan(0);
    expect(later.heading).toBeLessThan(Math.atan2(6, 10));
  });

  it('jumps with the rider when a respawn moves it far away', () => {
    const start = startRig(ride(0, 0, 0), [], 55);
    const respawned = followRig(start, { ...calm, ride: ride(0, 0, 80) }, FRAME);
    const goal = chaseCamera({ x: 0, y: 0, z: 80 }, 0, dollyScale(55, respawned.fov));
    expect(respawned.position.z).toBeCloseTo(goal.position.z, 3);
  });

  it('never goes under the snow, even over a kicker', () => {
    const kicker = segmentItems(2).kickers[0] ?? { x: 0, z: 0 };
    const lip = ride(kicker.x, KICKER.height, kicker.z + KICKER.length + 3.2);
    let rig = startRig(lip, [], 55);
    for (let i = 0; i < 30; i++) {
      rig = followRig(rig, { ...calm, ride: lip }, FRAME);
      expect(rig.position.y).toBeGreaterThan(groundHeight(rig.position.x, rig.position.z) + 0.5);
    }
  });

  it('stays out of a pine crown right behind the rider, no nearer than the shortest boom', () => {
    const at = ride(0, 0, 0);
    const behind = chaseCamera(at.position, 0).position;
    const pine = { x: behind.x + 0.4, z: behind.z, scale: 1 };
    const rig = settle({ ...calm, ride: at, pines: [pine] }, 2);
    expect(Math.hypot(rig.position.x - pine.x, rig.position.z - pine.z)).toBeGreaterThanOrEqual(
      PINE_CLEARANCE - 1e-6,
    );
    expect(Math.hypot(rig.position.x, rig.position.z)).toBeGreaterThanOrEqual(MIN_BOOM - 1e-6);
  });

  it('stays out of a pine crown when the rider has crashed into it', () => {
    const at = ride(0, 0, 0, 0, 0);
    const pine = { x: 0.2, z: -1.7, scale: 1.1 };
    const rig = settle({ ...calm, ride: at, pines: [pine] }, 2);
    expect(Math.hypot(rig.position.x - pine.x, rig.position.z - pine.z)).toBeGreaterThanOrEqual(
      PINE_CLEARANCE * pine.scale - 1e-6,
    );
  });

  it.each([
    [28.5, 5],
    [36, 81],
    [18, 6],
  ])('clears overlapping crowns in the generated forest around (%d, %d)', (x, z) => {
    const at = ride(x, 0, z, 0, 0);
    const pines = pinesAround(z);
    let rig = startRig(at, pines, 55);
    for (let i = 0; i < 120; i++) rig = followRig(rig, { ...calm, ride: at, pines }, FRAME);
    const inside = pines.filter(
      (pine) =>
        Math.hypot(rig.position.x - pine.x, rig.position.z - pine.z) <
        PINE_CLEARANCE * pine.scale - 1e-6,
    );
    expect(inside).toEqual([]);
  });

  it.each([
    [17, 80],
    [24.5, 8],
    [36, 81],
  ])('holds still beside a rider standing in the trees at (%d, %d)', (x, z) => {
    const at = ride(x, 0, z, 0, 0);
    const pines = pinesAround(z);
    let rig = startRig(at, pines, 55);
    for (let i = 0; i < 180; i++) rig = followRig(rig, { ...calm, ride: at, pines }, FRAME);
    let largest = 0;
    for (let i = 0; i < 120; i++) {
      const next = followRig(rig, { ...calm, ride: at, pines }, FRAME);
      largest = Math.max(
        largest,
        Math.hypot(next.position.x - rig.position.x, next.position.z - rig.position.z),
      );
      rig = next;
    }
    expect(largest).toBeLessThan(0.05);
  });

  it.each([
    [24.5, 8],
    [36, 81],
    [17, 80],
    [18.5, 110.75],
  ])('keeps the rider inside the view after dodging crowns at (%d, %d)', (x, z) => {
    const at = ride(x, 0.15, z, 0, 0);
    const pines = pinesAround(z);
    let rig = startRig(at, pines, 55);
    for (let i = 0; i < 180; i++) rig = followRig(rig, { ...calm, ride: at, pines }, FRAME);
    const look = {
      x: rig.target.x - rig.position.x,
      y: rig.target.y - rig.position.y,
      z: rig.target.z - rig.position.z,
    };
    const toRider = {
      x: at.position.x - rig.position.x,
      y: at.position.y - rig.position.y,
      z: at.position.z - rig.position.z,
    };
    const cos =
      (look.x * toRider.x + look.y * toRider.y + look.z * toRider.z) /
      (Math.hypot(look.x, look.y, look.z) * Math.hypot(toRider.x, toRider.y, toRider.z));
    expect(Math.acos(cos)).toBeLessThan(VIEW_LIMIT);
  });

  it('never passes through a crown while riding along the forest edge', () => {
    let rig = startRig(ride(18, 0, 0, 0, 12), pinesAround(0), 55);
    for (let frame = 1; frame <= 300; frame++) {
      const z = frame * 0.2;
      const pines = pinesAround(z);
      rig = followRig(rig, { ...calm, ride: ride(18, 0, z, 0, 12), pines }, FRAME);
      for (const pine of pines) {
        const away = Math.hypot(rig.position.x - pine.x, rig.position.z - pine.z);
        expect(away).toBeGreaterThanOrEqual(PINE_CLEARANCE * pine.scale - 1e-6);
      }
    }
  });

  function offsetThroughCarve(turnRate: number) {
    const speed = 12;
    let heading = 0;
    let at = ride(0, 0, 0, 0, speed);
    let rig = settle({ ...calm, ride: at }, 2);
    const offset = () => {
      const look = Math.atan2(rig.target.x - rig.position.x, rig.target.z - rig.position.z);
      return Math.atan2(at.position.x - rig.position.x, at.position.z - rig.position.z) - look;
    };
    const rest = offset();
    for (let frame = 1; frame <= 60; frame++) {
      heading += turnRate * FRAME;
      const velocity = { x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed };
      const position = {
        x: at.position.x + velocity.x * FRAME,
        y: 0,
        z: at.position.z + velocity.z * FRAME,
      };
      at = { ...at, position, velocity, heading };
      rig = followRig(rig, { ...calm, ride: at }, FRAME);
    }
    return { rest, carving: offset() };
  }

  it.each([
    ['right', -0.8],
    ['left', 0.8],
  ])('keeps her whole body on a portrait screen through a hard %s carve', (_, turnRate) => {
    const halfAcross = (20 * Math.PI) / 180;
    const bodyAndLean = (15 * Math.PI) / 180;
    const { carving } = offsetThroughCarve(turnRate);
    expect(Math.abs(carving)).toBeLessThan(halfAcross - bodyAndLean);
  });

  it('keeps the rider in view on every frame of a run past the trees', () => {
    let rig = startRig(ride(18, 0.15, 0, 0, 12), pinesAround(0), 55);
    for (let frame = 1; frame <= 300; frame++) {
      const at = ride(18, 0.15, frame * 0.2, 0, 12);
      rig = followRig(rig, { ...calm, ride: at, pines: pinesAround(at.position.z) }, FRAME);
      expect(riderAngle(rig, at.position)).toBeLessThan(VIEW_LIMIT);
    }
  });

  it('keeps at least the shortest boom among overlapping crowns', () => {
    const at = ride(18.5, 0.15, 110.75, 0, 0);
    const pines = pinesAround(110.75);
    let rig = startRig(at, pines, 55);
    for (let i = 0; i < 180; i++) rig = followRig(rig, { ...calm, ride: at, pines }, FRAME);
    const boom = Math.hypot(rig.position.x - at.position.x, rig.position.z - at.position.z);
    expect(boom).toBeGreaterThanOrEqual(MIN_BOOM - 1e-6);
  });

  it('shakes briefly on landing and not at all with reduced motion', () => {
    const at = ride(0, 0, 0);
    const steady = settle({ ...calm, ride: at }, 2);
    const landing = { ...calm, ride: at, landed: true };
    let shaken = followRig(steady, landing, FRAME);
    let moved = 0;
    for (let i = 0; i < 6; i++) {
      shaken = followRig(shaken, { ...calm, ride: at }, FRAME);
      moved = Math.max(moved, Math.abs(shaken.position.y - steady.position.y));
    }
    expect(moved).toBeGreaterThan(0.01);
    let still = followRig(steady, { ...landing, reduceMotion: true }, FRAME);
    for (let i = 0; i < 6; i++)
      still = followRig(still, { ...calm, ride: at, reduceMotion: true }, FRAME);
    expect(Math.abs(still.position.y - steady.position.y)).toBeLessThan(1e-3);
    for (let i = 0; i < 60; i++) shaken = followRig(shaken, { ...calm, ride: at }, FRAME);
    expect(Math.abs(shaken.position.y - steady.position.y)).toBeLessThan(1e-3);
  });
});

describe('crownFade', () => {
  const eye = { x: 0, y: 1.9, z: -3.4 };
  const rider = { x: 0, y: 0, z: 0 };

  it('leaves a pine off to the side solid', () => {
    expect(crownFade({ x: 6, z: -1, scale: 1 }, eye, rider)).toBe(1);
  });

  it('fades a pine whose crown covers the line from the camera to the rider', () => {
    expect(crownFade({ x: 0.8, z: -1.5, scale: 1 }, eye, rider)).toBeLessThan(0.5);
  });

  it('fades a pine the rider has crashed under', () => {
    expect(crownFade({ x: 0.4, z: 0.6, scale: 1.2 }, eye, rider)).toBeLessThan(0.5);
  });

  it('fades smoothly between solid and faded', () => {
    const edge = crownFade({ x: PINE_CLEARANCE + 0.3, z: -1.5, scale: 1 }, eye, rider);
    expect(edge).toBeGreaterThan(0.2);
    expect(edge).toBeLessThan(1);
  });
});

describe('long air pull-back', () => {
  const flying = ride(0, 0, 0);
  const plain = settle({ ...calm, ride: flying }, 2);
  const pulled = (over: Partial<RigInput>, seconds: number) => {
    let rig = plain;
    for (let t = 0; t < seconds - 1e-9; t += FRAME) {
      rig = followRig(rig, { ...calm, ride: flying, longAir: true, ...over }, FRAME);
    }
    return rig;
  };

  it('backs the boom off 1.2 m and lifts it 0.6 m, most of it within a quarter second', () => {
    const quarter = pulled({}, AIR_CAMERA.inSeconds);
    expect(plain.position.z - quarter.position.z).toBeGreaterThan(0.8 * AIR_CAMERA.back);
    const out = pulled({}, 0.4);
    expect(plain.position.z - out.position.z).toBeCloseTo(AIR_CAMERA.back, 1);
    expect(out.position.y - plain.position.y).toBeCloseTo(AIR_CAMERA.up, 1);
  });

  it('aims at her hips while pulled out', () => {
    const out = pulled({}, 0.5);
    expect(out.target.y).toBeCloseTo(flying.position.y + AIR_CAMERA.hipHeight, 1);
    expect(out.target.z).toBeCloseTo(flying.position.z, 1);
  });

  it('settles back to the plain chase 0.4 s after she lands', () => {
    let rig = pulled({}, 0.5);
    for (let t = 0; t < AIR_CAMERA.outSeconds + 0.1; t += FRAME) {
      rig = followRig(rig, { ...calm, ride: flying }, FRAME);
    }
    expect(rig.position.z).toBeCloseTo(plain.position.z, 1);
    expect(rig.position.y).toBeCloseTo(plain.position.y, 1);
  });

  it('stays put under reduced motion', () => {
    const still = pulled({ reduceMotion: true }, 0.5);
    expect(still.position.z).toBeCloseTo(plain.position.z, 3);
    expect(still.target.y).toBeCloseTo(plain.target.y, 3);
  });
});
