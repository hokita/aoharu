import { describe, expect, it } from 'vitest';

import { startGame } from '../game.ts';
import { startRide } from '../ride.ts';
import {
  blendRide,
  CHASE_BACK,
  CHASE_UP,
  chaseCamera,
  riderLocal,
  riderYaw,
  shownRide,
  shownSpin,
  verticalFov,
} from '../view.ts';

describe('blendRide', () => {
  it('places the rider between the last two steps by alpha', () => {
    const a = startRide();
    const b = { ...a, position: { x: 2, y: 1, z: 4 }, heading: 0.4 };
    const mid = blendRide(a, b, 0.25);
    expect(mid.position).toEqual({ x: 0.5, y: 0.25, z: 1 });
    expect(mid.heading).toBeCloseTo(0.1);
  });
});

describe('shownRide', () => {
  const before = startGame();
  const moved = { ...before.ride, position: { x: 2, y: 0, z: 4 } };

  it('blends the last two steps of the same ride', () => {
    const shown = shownRide(before, { ...before, ride: moved }, 0.5);
    expect(shown.position).toEqual({ x: 1, y: 0, z: 2 });
  });

  it('shows the respawned rider where she was put back, not on the way there', () => {
    const after = { ...before, respawns: before.respawns + 1, ride: moved };
    expect(shownRide(before, after, 0.25).position).toEqual(moved.position);
  });
});

describe('riderYaw', () => {
  it('turns the board nose, which points along +x in the model, to the travel direction', () => {
    const yaw = riderYaw(0);
    expect(Math.cos(yaw)).toBeCloseTo(0);
    expect(-Math.sin(yaw)).toBeCloseTo(1);
  });
});

describe('chaseCamera', () => {
  it('sits behind and above the rider and looks ahead of her', () => {
    const view = chaseCamera({ x: 0, y: 0, z: 10 }, 0);
    expect(view.position).toEqual({ x: 0, y: CHASE_UP, z: 10 - CHASE_BACK });
    expect(view.target.z).toBeGreaterThan(10);
  });
});

describe('verticalFov', () => {
  it('keeps the 55 degree lens on landscape screens', () => {
    expect(verticalFov(1440 / 900)).toBe(55);
  });

  it('opens up on a portrait phone so the view is at least 46 degrees across', () => {
    const vertical = verticalFov(390 / 844);
    const across = 2 * Math.atan(Math.tan((vertical * Math.PI) / 360) * (390 / 844));
    expect((across * 180) / Math.PI).toBeCloseTo(46);
    expect(vertical).toBeLessThan(90);
  });
});

describe('shownSpin', () => {
  const at = (angle: number, respawns = 0) => ({
    ...startGame(),
    respawns,
    spin: { ...startGame().spin, angle },
  });

  it('blends the spin between two steps', () => {
    expect(shownSpin(at(0), at(-0.2), 0.5)).toBeCloseTo(-0.1);
  });

  it('blends the short way when the angle drops whole turns on landing', () => {
    const landedAt = (-350 * Math.PI) / 180;
    const settled = landedAt + 2 * Math.PI + 0.01;
    const shown = shownSpin(at(landedAt), at(settled), 0.5);
    expect(Math.cos(shown - landedAt)).toBeCloseTo(1, 3);
  });

  it('shows the new spin straight away after a respawn', () => {
    expect(shownSpin(at(2), at(0, 1), 0.3)).toBe(0);
  });
});

describe('riderLocal', () => {
  it('keeps a lean as it is riding forward and mirrors it riding switch', () => {
    expect(riderLocal(0.3, 0)).toBeCloseTo(0.3);
    expect(riderLocal(0.3, Math.PI)).toBeCloseTo(-0.3);
    expect(riderLocal(0.3, -Math.PI)).toBeCloseTo(-0.3);
  });

  it('fades the lean through a spin instead of flipping it at once', () => {
    expect(riderLocal(0.3, Math.PI / 2)).toBeCloseTo(0);
    expect(Math.abs(riderLocal(0.3, Math.PI / 3))).toBeLessThan(0.3);
  });
});
