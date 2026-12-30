import { describe, expect, it } from 'vitest';

import {
  autoRotates,
  FACE_LIFT,
  FOCUS_DISTANCE,
  FOCUS_PARTS,
  focusChoices,
  focusTarget,
  focusView,
  followTurn,
  ORBIT,
  type RiderPoints,
} from '../inspect.ts';

const FOV_DEGREES = 38;
const halfHeightSeen = (distance: number) =>
  distance * Math.tan(((FOV_DEGREES / 2) * Math.PI) / 180);

const faceCentre = (p: RiderPoints) => ({ ...p.head, y: p.head.y + FACE_LIFT });

const points: RiderPoints = {
  head: { x: 0.05, y: 1.5, z: 0.02 },
  faceFront: { x: 0.05, y: 1.5, z: 0.12 },
  faceForward: { x: 0, y: 0, z: 1 },
  faceUp: { x: 0, y: 1, z: 0 },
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
    expect(view.target).toEqual(faceCentre(points));
    expect(view.position.z - view.target.z).toBeCloseTo(FOCUS_DISTANCE.face, 1);
    expect(view.position.y).toBe(view.target.y);
  });

  it('lifts the face point along the head, so a head bowed to the board stays framed', () => {
    const bowed = { ...points, faceUp: { x: 0, y: 0.6, z: 0.8 } };
    expect(focusView('face', bowed).target).toEqual({
      x: points.head.x,
      y: points.head.y + 0.6 * FACE_LIFT,
      z: points.head.z + 0.8 * FACE_LIFT,
    });
  });

  it('follows where the head looks when she turns it away from her body', () => {
    const turned = { ...points, faceForward: { x: 0.98, y: -0.2, z: 0 } };
    const view = focusView('face', turned);
    expect(view.position.x - view.target.x).toBeCloseTo(FOCUS_DISTANCE.face, 5);
    expect(view.position.z).toBeCloseTo(view.target.z, 5);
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
    expect(focusChoices({ ready: true })).toEqual(FOCUS_PARTS);
    expect(focusChoices({ ready: false })).toEqual([]);
  });
});

describe('focusTarget', () => {
  it('follows the part as the clip moves it', () => {
    const moved = { ...points, hand: { x: -0.2, y: 0.9, z: 0.3 } };
    expect(focusTarget('hands', moved)).toEqual(moved.hand);
    expect(focusTarget('face', moved)).toEqual(faceCentre(points));
  });
});

describe('followTurn', () => {
  it('swings the camera offset around with the head as a clip turns it', () => {
    const offset = { x: 0, y: 0.1, z: 0.9 };
    const turned = followTurn(offset, { x: 0, y: 0, z: 1 }, { x: 1, y: -0.3, z: 0 });
    expect(turned.x).toBeCloseTo(0.9, 5);
    expect(turned.y).toBe(0.1);
    expect(turned.z).toBeCloseTo(0, 5);
  });

  it('keeps the offset the user orbited to when the head holds still', () => {
    const offset = { x: 0.4, y: 0.2, z: 0.7 };
    const facing = { x: 0.6, y: 0, z: 0.8 };
    const held = followTurn(offset, facing, facing);
    expect(held.x).toBeCloseTo(offset.x, 9);
    expect(held.z).toBeCloseTo(offset.z, 9);
  });
});
