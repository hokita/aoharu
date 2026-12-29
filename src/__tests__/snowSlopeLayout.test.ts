import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { initialRide } from '../core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { HALF_WIDTH, TREE_R, VIEW_AHEAD } from '../core/snow/tuning';
import {
  approachView,
  type CameraView,
  chaseCamera,
  portraitCamera,
  RIDER_SCALE,
  shownObstacles,
  VIEW_BEHIND,
  viewFor,
  wallTrees,
} from '../snow3d/slopeLayout';

const RIDER_HEIGHT = 1.75;
const SHEET_TOP_NDC = 1 - 2 * (560 / 912);

function screenY(view: CameraView, point: [number, number, number]): number {
  const camera = new PerspectiveCamera(view.fov, 420 / 912, 0.1, 200);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
  return new Vector3(...point).project(camera).y;
}

describe('portraitCamera', () => {
  const ride = { ...initialRide(1), x: 1.5, z: 40 };
  const view = portraitCamera(ride);
  const feet: [number, number, number] = [1.5, 0, -40];
  const head: [number, number, number] = [1.5, RIDER_HEIGHT * RIDER_SCALE, -40];

  it('frames her whole body above the sheet', () => {
    expect(screenY(view, feet)).toBeGreaterThan(SHEET_TOP_NDC);
    expect(screenY(view, head)).toBeLessThan(0.95);
  });

  it('looks at her from the front three-quarter side', () => {
    expect(view.position[0]).toBeGreaterThan(ride.x);
    expect(view.position[2]).toBeGreaterThan(-ride.z);
  });
});

describe('viewFor', () => {
  const ride = { ...initialRide(1), z: 40 };
  const crashed = { ...ride, crashed: true };

  it('uses the portrait on the title and the chase camera while riding', () => {
    expect(viewFor({ phase: 'title', ride, crashMs: null })).toEqual(portraitCamera(ride));
    expect(viewFor({ phase: 'riding', ride, crashMs: null })).toEqual(chaseCamera(ride));
    expect(viewFor({ phase: 'paused', ride, crashMs: null })).toEqual(chaseCamera(ride));
  });

  it('keeps the chase camera through the crash, then turns to the portrait', () => {
    const during = { phase: 'result' as const, ride: crashed, crashMs: RESULT_AFTER_CRASH_MS - 1 };
    expect(viewFor(during)).toEqual(chaseCamera(crashed));
    expect(viewFor({ ...during, crashMs: RESULT_AFTER_CRASH_MS })).toEqual(portraitCamera(crashed));
  });
});

describe('approachView', () => {
  const from = chaseCamera(initialRide(1));
  const to = portraitCamera(initialRide(1));

  it('eases part of the way in one frame', () => {
    const next = approachView(from, to, 16);
    expect(next.position[0]).toBeGreaterThan(from.position[0]);
    expect(next.position[0]).toBeLessThan(to.position[0]);
  });

  it('arrives after a long frame', () => {
    expect(approachView(from, to, 5000)).toEqual(to);
  });
});

describe('chaseCamera', () => {
  it('sits 5.6 m up and 8.2 m behind the rider, looking 11 m ahead', () => {
    const ride = { ...initialRide(1), x: 2, z: 100 };
    expect(chaseCamera(ride)).toEqual({ position: [0, 5.6, -91.8], target: [0, 0, -111], fov: 55 });
  });
});

describe('wallTrees', () => {
  it('lines both edges outside the course', () => {
    for (const tree of wallTrees(250)) {
      expect(Math.abs(tree.x)).toBeGreaterThan(HALF_WIDTH + TREE_R / 2);
      expect(tree.kind).toBe('tree');
    }
  });

  it('covers the view from behind the rider to the fog line', () => {
    const zs = wallTrees(250).map((tree) => tree.z);
    expect(Math.min(...zs)).toBeLessThanOrEqual(250 - VIEW_BEHIND + 2.5);
    expect(Math.max(...zs)).toBeGreaterThanOrEqual(250 + VIEW_AHEAD - 2.5);
  });

  it('keeps each tree in place as the rider moves', () => {
    const key = (t: { x: number; z: number }) => `${t.x}:${t.z}`;
    const before = new Set(wallTrees(250).map(key));
    const shared = wallTrees(251.3).filter((tree) => before.has(key(tree)));
    expect(shared.length).toBeGreaterThan(wallTrees(250).length - 6);
  });
});

describe('shownObstacles', () => {
  const ride = { ...initialRide(1), x: 5.5, z: 80 };
  const view = portraitCamera(ride);
  const between = (k: number) => ({
    x: view.position[0] + (view.target[0] - view.position[0]) * k,
    z: -(view.position[2] + (view.target[2] - view.position[2]) * k),
    r: TREE_R,
    kind: 'tree' as const,
  });

  const title = { phase: 'title' as const, ride, crashMs: null };

  it('drops trees standing between the portrait camera and her', () => {
    const blocking = [between(0.3), between(0.6)];
    expect(shownObstacles(blocking, title)).toEqual([]);
  });

  it('keeps trees off to the side', () => {
    const aside = { ...between(0.5), z: between(0.5).z + 6 };
    expect(shownObstacles([aside], title)).toEqual([aside]);
  });

  it('keeps every obstacle while riding', () => {
    const blocking = [between(0.5)];
    expect(shownObstacles(blocking, { ...title, phase: 'riding' })).toEqual(blocking);
  });
});
