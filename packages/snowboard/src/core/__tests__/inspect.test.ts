import { describe, expect, it } from 'vitest';

import {
  autoRotates,
  FOCUS_DISTANCE,
  FOCUS_PARTS,
  focusChoices,
  focusTarget,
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
    const view = focusView('face', points);
    expect(view.target).toEqual(points.head);
    expect(view.position.z - view.target.z).toBeCloseTo(FOCUS_DISTANCE.face, 1);
    expect(view.position.y).toBe(view.target.y);
  });

  it('looks at the glove from the side she faces, independent of the previous camera', () => {
    const view = focusView('hands', points);
    expect(view.target).toEqual(points.hand);
    expect(view.position.z).toBeGreaterThan(points.hand.z + 0.3);
  });

  it('frames the boots from in front of her and above, independent of the previous camera', () => {
    const view = focusView('boots', points);
    expect(view.target).toEqual({ x: 0, y: 0.05, z: 0 });
    expect(view.position.z).toBeGreaterThan(0.3);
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

describe('focusTarget', () => {
  it('follows the part as the clip moves it', () => {
    const moved = { ...points, hand: { x: -0.2, y: 0.9, z: 0.3 } };
    expect(focusTarget('hands', moved)).toEqual(moved.hand);
    expect(focusTarget('face', moved)).toEqual(points.head);
  });
});
