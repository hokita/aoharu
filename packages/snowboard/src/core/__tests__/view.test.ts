import { describe, expect, it } from 'vitest';

import { startGame } from '../game.ts';
import { startRide, type Vec3 } from '../ride.ts';
import {
  blendRide,
  CHASE_UP,
  chaseCamera,
  easePress,
  GRIND_LEAN,
  grindLean,
  PRESS_PITCH,
  pressPivot,
  riderLocal,
  riderYaw,
  ridingOf,
  shownFlip,
  shownRide,
  shownSpin,
  slideTurn,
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
  const rider = { x: 0, y: 0, z: 10 };
  const bearing = (from: Vec3, to: Vec3) => Math.atan2(to.x - from.x, to.z - from.z);

  it('sits directly behind and above the rider, on her travel line', () => {
    const view = chaseCamera(rider, 0);
    expect(view.position.y).toBeCloseTo(CHASE_UP);
    expect(view.position.z).toBeLessThan(rider.z);
    expect(view.position.x).toBeCloseTo(0);
    expect(view.target.x).toBeCloseTo(0);
  });

  it('stays on the travel line whichever way she travels', () => {
    const view = chaseCamera(rider, 0.6);
    expect(bearing(view.position, rider)).toBeCloseTo(0.6);
    expect(bearing(view.position, view.target)).toBeCloseTo(0.6);
  });

  it.each([
    ['portrait phone', 390 / 844],
    ['short portrait', 500 / 773],
    ['landscape', 1440 / 900],
  ])('keeps her and the course 20 m ahead on a %s screen', (_, aspect) => {
    const view = chaseCamera(rider, 0);
    const look = bearing(view.position, view.target);
    const halfAcross = Math.atan(Math.tan((verticalFov(aspect) * Math.PI) / 360) * aspect);
    const ahead = { x: 0, y: 0, z: rider.z + 20 };
    for (const point of [rider, ahead]) {
      expect(Math.abs(bearing(view.position, point) - look)).toBeLessThan(halfAcross * 0.75);
    }
  });
});

describe('verticalFov', () => {
  it('keeps the 55 degree lens on landscape screens', () => {
    expect(verticalFov(1440 / 900)).toBe(55);
  });

  it('opens up on a portrait phone, but less than a 46 degree width would need', () => {
    const vertical = verticalFov(390 / 844);
    const across = 2 * Math.atan(Math.tan((vertical * Math.PI) / 360) * (390 / 844));
    expect((across * 180) / Math.PI).toBeGreaterThanOrEqual(36);
    expect(vertical).toBeLessThanOrEqual(77);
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

describe('ridingOf', () => {
  it('rides regular facing forward and switch once she has turned past sideways', () => {
    expect(ridingOf(0)).toBe('regular');
    expect(ridingOf(Math.PI / 3)).toBe('regular');
    expect(ridingOf(Math.PI)).toBe('switch');
    expect(ridingOf(-Math.PI * 0.6)).toBe('switch');
    expect(ridingOf(2 * Math.PI)).toBe('regular');
  });
});

describe('shownFlip', () => {
  const at = (angle: number, respawns = 0) => ({
    ...startGame(),
    respawns,
    flip: { ...startGame().flip, direction: 'back' as const, angle },
  });

  it('blends the flip between two steps', () => {
    expect(shownFlip(at(-1), at(-1.2), 0.5)).toBeCloseTo(-1.1);
  });

  it('blends the short way when the flip resets to upright on landing', () => {
    const landedAt = -2 * Math.PI + 0.2;
    const shown = shownFlip(at(landedAt), at(0), 0.5);
    expect(Math.cos(shown - (landedAt - 0.1))).toBeCloseTo(1, 6);
  });

  it('shows upright straight away after a respawn', () => {
    expect(shownFlip(at(2), at(0, 1), 0.3)).toBe(0);
  });
});

describe('grindLean', () => {
  it('tips her toward the side the balance meter shows, up to a limit', () => {
    expect(grindLean(1)).toBeCloseTo(GRIND_LEAN);
    expect(grindLean(-0.5)).toBeCloseTo(-GRIND_LEAN / 2);
    expect(grindLean(3)).toBeCloseTo(GRIND_LEAN);
  });
});

describe('slideTurn', () => {
  it('holds the board across the rail while she slides, then turns it back after', () => {
    expect(slideTurn(0, 1.5, 0.016)).toBe(1.5);
    const after = slideTurn(1.5, null, 0.3);
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(0.2);
  });
});

describe('press pose', () => {
  it('eases the board down onto the pressed end and back to flat', () => {
    let pitch = 0;
    for (let i = 0; i < 60; i++) pitch = easePress(pitch, 'nose', 1 / 60);
    expect(pitch).toBeCloseTo(-PRESS_PITCH, 3);
    for (let i = 0; i < 60; i++) pitch = easePress(pitch, null, 1 / 60);
    expect(pitch).toBeCloseTo(0, 3);
    for (let i = 0; i < 60; i++) pitch = easePress(pitch, 'tail', 1 / 60);
    expect(pitch).toBeCloseTo(PRESS_PITCH, 3);
  });

  it('pivots on the nose when tipped forward and on the tail when tipped back', () => {
    expect(pressPivot(-PRESS_PITCH)).toBeGreaterThan(0.7);
    expect(pressPivot(PRESS_PITCH)).toBeLessThan(-0.7);
    expect(pressPivot(0)).toBe(0);
  });
});
