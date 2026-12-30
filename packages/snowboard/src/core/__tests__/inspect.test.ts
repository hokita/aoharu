import { describe, expect, it } from 'vitest';

import {
  autoRotates,
  FOCUS_DISTANCE,
  FOCUS_PARTS,
  focusChoices,
  focusView,
  ORBIT,
  type RiderPoints,
} from '../inspect.ts';

const FOV_DEGREES = 38;
const halfHeightSeen = (distance: number) =>
  distance * Math.tan(((FOV_DEGREES / 2) * Math.PI) / 180);

const points: RiderPoints = {
  head: { x: 0.05, y: 1.5, z: 0.02 },
  faceFront: { x: 0.05, y: 1.5, z: 0.12 },
  chest: { x: 0, y: 1.2, z: 0 },
  hand: { x: -0.6, y: 1.0, z: 0.1 },
  feet: [
    { x: -0.18, y: 0.05, z: 0.1 },
    { x: 0.18, y: 0.05, z: -0.1 },
  ],
};

describe('ORBIT', () => {
  it('lets pinch come close enough that the head fills most of a phone screen', () => {
    expect(halfHeightSeen(ORBIT.minDistance)).toBeLessThanOrEqual(0.2);
  });
});

describe('focusView', () => {
  it('looks at the face from the front, whichever way she is turned', () => {
    const view = focusView('face', points, { x: 0, y: 0, z: -2 });
    expect(view.target).toEqual(points.head);
    expect(view.position.z - view.target.z).toBeCloseTo(FOCUS_DISTANCE.face, 1);
    expect(view.position.y).toBe(view.target.y);
  });

  it('looks at the glove from outside her body, not through it', () => {
    const view = focusView('hands', points, { x: 2, y: 0, z: 0 });
    expect(view.target).toEqual(points.hand);
    expect(view.position.x).toBeLessThan(points.hand.x);
  });

  it('frames the boots between both feet from above the board', () => {
    const view = focusView('boots', points, { x: 1, y: -1, z: 0 });
    expect(view.target).toEqual({ x: 0, y: 0.05, z: 0 });
    expect(view.position.y).toBeGreaterThan(view.target.y + 0.2);
  });

  it('never focuses closer than pinch is allowed to go', () => {
    for (const distance of Object.values(FOCUS_DISTANCE)) {
      expect(distance).toBeGreaterThanOrEqual(ORBIT.minDistance);
    }
  });
});

describe('ORBIT.maxPolarAngle', () => {
  it('allows a level look so the face is not seen from above', () => {
    expect(ORBIT.maxPolarAngle).toBeGreaterThanOrEqual(Math.PI / 2);
  });
});

describe('autoRotates', () => {
  it('turns the rider until the first touch, then holds still for close looks', () => {
    expect(autoRotates({ reducedMotion: false, touched: false })).toBe(true);
    expect(autoRotates({ reducedMotion: false, touched: true })).toBe(false);
    expect(autoRotates({ reducedMotion: true, touched: false })).toBe(false);
  });
});

describe('focusChoices', () => {
  it('offers close-ups only once the Meshy rider, whose bones they aim at, has loaded', () => {
    expect(focusChoices({ meshy: true, ready: true })).toEqual(FOCUS_PARTS);
    expect(focusChoices({ meshy: true, ready: false })).toEqual([]);
    expect(focusChoices({ meshy: false, ready: true })).toEqual([]);
  });
});
