import { describe, expect, it } from 'vitest';

import type { Air } from '../core/snow/air';
import { steerFrom } from '../core/snow/flow';
import { type Ramp, rampAt, rampHeightAt } from '../core/snow/ramps';
import {
  distanceOf,
  initialRide,
  type Ride,
  type Steer,
  scoreOf,
  stepRide,
} from '../core/snow/ride';
import {
  halfTurns,
  landsClean,
  MAX_HALF_TURNS,
  READOUT_SECONDS,
  stepSpin,
  trickBonus,
  trickReadout,
} from '../core/snow/tricks';
import {
  CARVE_SPEED,
  LAND_TOLERANCE,
  RAMP_WIDTH,
  SPIN_RATE,
  STEP_MS,
  TRICK_BONUS,
} from '../core/snow/tuning';

const DT = STEP_MS / 1000;
const deg = (degrees: number) => (degrees * Math.PI) / 180;
const armed = (spin = 0): Air => ({ vy: 0, spin, armed: true, launched: true });

function hold(air: Air, steer: Steer, seconds: number): Air {
  let next = air;
  for (let step = 0; step < Math.round(seconds / DT); step++) next = stepSpin(next, steer, DT);
  return next;
}

function firstRamp(seed: number): Ramp {
  for (let index = 0; index < 40; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null) return ramp;
  }
  throw new Error(`seed ${seed} has no kicker in its first 40 chunks`);
}

const ramp = firstRamp(7);
const beforeLip: Ride = { ...initialRide(7), t: 10, x: ramp.x, z: ramp.z - 0.05 };
const aboutToLand = (spin: number): Ride => ({
  ...beforeLip,
  z: ramp.z + 8,
  y: 0.02,
  air: { vy: -5, spin, armed: true, launched: true },
});

describe('stepSpin', () => {
  it('spins 612 degrees a second toward the held side once armed', () => {
    expect(SPIN_RATE).toBeCloseTo(deg(612));
    expect(hold(armed(), 1, 0.5).spin).toBeCloseTo(deg(-306), 1);
    expect(hold(armed(), -1, 0.5).spin).toBeCloseTo(deg(306), 1);
  });

  it('does not spin on a hold carried over the lip', () => {
    const carried: Air = { vy: 0, spin: 0, armed: false, launched: true };
    expect(hold(carried, 1, 0.3)).toEqual(carried);
  });

  it('arms on the first released step, then spins', () => {
    const released = stepSpin({ vy: 0, spin: 0, armed: false, launched: true }, 0, DT);
    expect(released).toMatchObject({ spin: 0, armed: true });
    expect(stepSpin(released, 1, DT).spin).toBeCloseTo(-SPIN_RATE * DT);
  });

  it('released, turns to the nearest half-turn and stops there', () => {
    expect(hold(armed(deg(250)), 0, 1).spin).toBeCloseTo(deg(180));
    expect(hold(armed(deg(280)), 0, 1).spin).toBeCloseTo(deg(360));
    expect(hold(armed(deg(-100)), 0, 1).spin).toBeCloseTo(deg(-180));
    expect(hold(armed(deg(40)), 0, 1).spin).toBeCloseTo(0);
  });

  it('counts both sides held as released', () => {
    const both = steerFrom([{ x: 10 }, { x: 400 }], { left: false, right: false });
    expect(both).toBe(0);
    expect(hold(armed(deg(280)), both, 1).spin).toBeCloseTo(deg(360));
  });

  it('leaves the vertical speed alone', () => {
    expect(stepSpin({ vy: 3.5, spin: 0, armed: true, launched: true }, 1, DT).vy).toBe(3.5);
  });
});

describe('landing check', () => {
  it('allows 30 degrees either side of a half-turn', () => {
    expect(LAND_TOLERANCE).toBeCloseTo(deg(30));
    for (const clean of [0, 30, 150, 180, 210, 351, -150, 540, 705]) {
      expect(landsClean(deg(clean)), `${clean}`).toBe(true);
    }
    for (const bad of [31, 90, 149, 211, 329, -149, 271]) {
      expect(landsClean(deg(bad)), `${bad}`).toBe(false);
    }
  });

  it('counts half-turns in either direction', () => {
    expect([0, 170, 200, 351, -360, 540, 705].map((d) => halfTurns(deg(d)))).toEqual([
      0, 1, 1, 2, 2, 3, 4,
    ]);
  });

  it('pays +0, +10, +20, +40, +80 for 0 to 4 half-turns and +80 beyond', () => {
    expect(TRICK_BONUS).toEqual([0, 10, 20, 40, 80]);
    expect([0, 1, 2, 3, 4, 5, 6].map(trickBonus)).toEqual([0, 10, 20, 40, 80, 80, 80]);
  });
});

describe('a jump with a spin', () => {
  it('takes off unarmed when a side is held and armed when it is not', () => {
    expect(stepRide(beforeLip, 1, STEP_MS).air).toMatchObject({ spin: 0, armed: false });
    expect(stepRide(beforeLip, 0, STEP_MS).air).toMatchObject({ spin: 0, armed: true });
  });

  it('does not turn the board while a carried hold stays down', () => {
    let ride = stepRide(beforeLip, 1, STEP_MS);
    for (let step = 0; step < 18; step++) ride = stepRide(ride, 1, STEP_MS);
    expect(ride.air?.spin).toBe(0);
  });

  it('lands a 360 clean, pays 20 m and remembers the trick', () => {
    const landed = stepRide(aboutToLand(deg(-360)), 0, STEP_MS);
    expect(landed).toMatchObject({ air: null, y: 0, crashed: false, bonus: 20 });
    expect(landed.landed).toEqual({ turns: 2, bonus: 20, t: landed.t });
  });

  it('records a straight landing with no bonus', () => {
    const landed = stepRide(aboutToLand(0), 0, STEP_MS);
    expect(landed).toMatchObject({ crashed: false, bonus: 0 });
    expect(landed.landed).toMatchObject({ turns: 0, bonus: 0 });
  });

  it('ends the run on a landing caught mid-rotation and keeps the earlier bonus', () => {
    const earlier = { ...aboutToLand(deg(100)), bonus: 30, landed: { turns: 2, bonus: 20, t: 4 } };
    const landed = stepRide(earlier, 1, STEP_MS);
    expect(landed).toMatchObject({ air: null, crashed: true, bonus: 30 });
    expect(landed.landed).toEqual({ turns: 2, bonus: 20, t: 4 });
  });

  it('remembers the angle of a landing caught mid-rotation, and nothing after a clean one', () => {
    const missed = stepRide(aboutToLand(deg(100)), 0, STEP_MS);
    expect(missed.crashed).toBe(true);
    expect(missed.missed).toBeCloseTo(deg(100) + SPIN_RATE * (STEP_MS / 1000), 5);
    expect(stepRide(aboutToLand(deg(-360)), 0, STEP_MS).missed).toBeNull();
    expect(initialRide(1).missed).toBeNull();
  });

  it('carves on the next step when the side is still held at touchdown', () => {
    const landed = stepRide(aboutToLand(deg(-175)), 1, STEP_MS);
    expect(landed).toMatchObject({ crashed: false, bonus: 10 });
    expect(stepRide(landed, 1, STEP_MS).vx).toBeGreaterThan(0);
  });

  it('never spins in a fall off the side of the kicker, whatever is pressed', () => {
    const z = ramp.z - 0.8;
    const start = {
      ...beforeLip,
      x: ramp.x + RAMP_WIDTH / 2 - 0.05,
      vx: CARVE_SPEED,
      z,
      y: rampHeightAt(ramp, ramp.x, z),
    };
    let ride = stepRide(start, 0, STEP_MS);
    expect(ride.air).not.toBeNull();
    const presses: Steer[] = [0, 0, -1, -1, -1, -1, -1, -1];
    for (const steer of presses) {
      if (ride.air === null) break;
      expect(ride.air.spin).toBe(0);
      ride = stepRide(ride, steer, STEP_MS);
    }
    while (ride.air !== null) ride = stepRide(ride, -1, STEP_MS);
    expect(ride).toMatchObject({ crashed: false, bonus: 0 });
  });

  it('adds the bonus to the score and leaves the distance alone', () => {
    const ride = { ...initialRide(1), z: 414.9, bonus: 20 };
    expect(scoreOf(ride)).toBe(434);
    expect(distanceOf(ride)).toBe(414);
    expect(initialRide(1)).toMatchObject({ bonus: 0, landed: null });
  });
});

describe('the 720 at top speed', () => {
  const TOP_SPEED_T = 200;
  const lip: Ride = {
    ...beforeLip,
    t: TOP_SPEED_T,
    y: rampHeightAt(ramp, ramp.x, ramp.z - 0.05),
  };

  function heldFrom(lateMs: number): Ride {
    let ride = stepRide(lip, 0, STEP_MS);
    let airborneMs = 0;
    while (ride.air !== null) {
      ride = stepRide(ride, airborneMs >= lateMs ? 1 : 0, STEP_MS);
      airborneMs += STEP_MS;
    }
    return ride;
  }

  it('lands with the press on the first airborne step and with one up to 150 ms late', () => {
    for (const lateMs of [0, 50, 100, 150]) {
      const landed = heldFrom(lateMs);
      expect(landed.crashed, `${lateMs} ms late`).toBe(false);
      expect(landed.landed, `${lateMs} ms late`).toMatchObject({ turns: 4, bonus: 80 });
    }
  });

  it('is out of reach for a press 250 ms late', () => {
    expect(heldFrom(250).bonus).toBeLessThan(80);
  });

  it('stops the board at 720 however long the side is held', () => {
    expect(hold(armed(), 1, 3).spin).toBeCloseTo(deg(-720));
    expect(hold(armed(), -1, 3).spin).toBeCloseTo(deg(720));
    expect(MAX_HALF_TURNS).toBe(TRICK_BONUS.length - 1);
  });
});

describe('trickReadout', () => {
  const flying = (spin: number): Ride => ({ ...aboutToLand(spin), y: 1.5 });

  it('shows nothing on the ground or while a landing would still be straight', () => {
    expect(trickReadout(beforeLip)).toBeNull();
    expect(trickReadout(flying(0))).toBeNull();
    expect(trickReadout(flying(deg(29)))).toBeNull();
    expect(trickReadout(flying(deg(-29)))).toBeNull();
  });

  it('warns from 30 degrees, where a landing would already crash, naming the 180 ahead', () => {
    for (const degrees of [31, 45, 60, 89, -31, -89]) {
      expect(trickReadout(flying(deg(degrees))), `${degrees}`).toEqual({
        text: '180',
        tone: 'turning',
      });
    }
  });

  it('names the trick a landing now would count, and whether it would hold', () => {
    expect(trickReadout(flying(deg(300)))).toEqual({ text: '360', tone: 'turning' });
    expect(trickReadout(flying(deg(-345)))).toEqual({ text: '360', tone: 'safe' });
    expect(trickReadout(flying(deg(120)))).toEqual({ text: '180', tone: 'turning' });
    expect(trickReadout(flying(deg(545)))).toEqual({ text: '540', tone: 'safe' });
  });

  it('shows the landed trick and its bonus for 1.4 s', () => {
    expect(READOUT_SECONDS).toBe(1.4);
    const landed = { ...beforeLip, t: 20, landed: { turns: 2, bonus: 20, t: 19 } };
    expect(trickReadout(landed)).toEqual({ text: '360 +20 m', tone: 'landed' });
    expect(trickReadout({ ...landed, t: 20.5 })).toBeNull();
  });

  it('stays quiet after a straight landing', () => {
    expect(
      trickReadout({ ...beforeLip, t: 20, landed: { turns: 0, bonus: 0, t: 19.9 } }),
    ).toBeNull();
  });
});
