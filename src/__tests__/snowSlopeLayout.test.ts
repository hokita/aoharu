import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { initialRide } from '../core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { HALF_WIDTH, TREE_R, VIEW_AHEAD } from '../core/snow/tuning';
import {
  type CameraView,
  chaseCamera,
  portraitCamera,
  RIDER_SCALE,
  shakeView,
  shownObstacles,
  stepCamera,
  VIEW_BEHIND,
  wallTrees,
} from '../snow3d/slopeLayout';

const RIDER_HEIGHT = 1.75;
const FRAME_MS = 1000 / 60;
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

describe('stepCamera on its first frame', () => {
  const ride = { ...initialRide(1), z: 40 };
  const crashed = { ...ride, crashed: true };

  it('uses the portrait on the title and the chase camera while riding', () => {
    expect(stepCamera(null, { phase: 'title', ride, crashMs: null }, FRAME_MS).view).toEqual(
      portraitCamera(ride),
    );
    expect(stepCamera(null, { phase: 'riding', ride, crashMs: null }, FRAME_MS).view).toEqual(
      chaseCamera(ride),
    );
    expect(stepCamera(null, { phase: 'paused', ride, crashMs: null }, FRAME_MS).view).toEqual(
      chaseCamera(ride),
    );
  });

  it('keeps the chase camera through the crash, then turns to the portrait', () => {
    const during = { phase: 'result' as const, ride: crashed, crashMs: RESULT_AFTER_CRASH_MS - 1 };
    expect(stepCamera(null, during, FRAME_MS).view).toEqual(chaseCamera(crashed));
    expect(stepCamera(null, { ...during, crashMs: RESULT_AFTER_CRASH_MS }, FRAME_MS).view).toEqual(
      portraitCamera(crashed),
    );
  });
});

function ridingFor(ms: number, v: number) {
  let ride = { ...initialRide(1), v, z: 50 };
  let camera = stepCamera(null, { phase: 'riding', ride, crashMs: null }, FRAME_MS);
  for (let t = 0; t < ms; t += FRAME_MS) {
    ride = { ...ride, z: ride.z + (v * FRAME_MS) / 1000 };
    camera = stepCamera(camera.chase, { phase: 'riding', ride, crashMs: null }, FRAME_MS);
  }
  return { ride, view: camera.view };
}

const PHONE_ASPECT = 420 / 912;

describe('chaseCamera', () => {
  it('sits 5.6 m up and 8.2 m behind the rider, looking 11 m ahead', () => {
    const ride = { ...initialRide(1), x: 2, z: 100 };
    expect(chaseCamera(ride)).toEqual({ position: [2, 5.6, -91.8], target: [2, 0, -111], fov: 55 });
  });

  it('keeps the rider and her board on a phone screen anywhere across the course', () => {
    for (const x of [-HALF_WIDTH, -3, 0, 3, HALF_WIDTH]) {
      const ride = { ...initialRide(1), x, z: 100 };
      const view = chaseCamera(ride);
      const camera = new PerspectiveCamera(view.fov, PHONE_ASPECT, 0.1, 200);
      camera.position.set(...view.position);
      camera.lookAt(...view.target);
      camera.updateMatrixWorld(true);
      for (const [dx, dy] of [
        [-0.6, 0],
        [0.6, 0],
        [0, RIDER_HEIGHT * RIDER_SCALE],
      ]) {
        const ndc = new Vector3(x + dx, dy, -ride.z).project(camera);
        expect(Math.abs(ndc.x)).toBeLessThan(0.9);
        expect(Math.abs(ndc.y)).toBeLessThan(0.9);
      }
    }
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

describe('stepCamera', () => {
  it('keeps the chase camera 8.2 m behind her at the start speed', () => {
    const { ride, view } = ridingFor(2000, 10);
    expect(view).toEqual(chaseCamera(ride));
    expect(-ride.z - view.position[2]).toBeCloseTo(-8.2);
  });

  it('keeps the chase camera 8.2 m behind her at top speed', () => {
    const { ride, view } = ridingFor(2000, 24);
    expect(view).toEqual(chaseCamera(ride));
    expect(-ride.z - view.position[2]).toBeCloseTo(-8.2);
  });

  it('turns from the portrait to the chase camera in 0.4 s at 60 fps', () => {
    const ride = { ...initialRide(1), z: 40 };
    let camera = stepCamera(null, { phase: 'title', ride, crashMs: null }, FRAME_MS);
    expect(camera.view).toEqual(portraitCamera(ride));
    const riding = { phase: 'riding' as const, ride, crashMs: null };
    for (let frame = 0; frame < 12; frame++) camera = stepCamera(camera.chase, riding, FRAME_MS);
    expect(camera.view).not.toEqual(chaseCamera(ride));
    expect(camera.view).not.toEqual(portraitCamera(ride));
    for (let frame = 0; frame < 12; frame++) camera = stepCamera(camera.chase, riding, FRAME_MS);
    expect(camera.view).toEqual(chaseCamera(ride));
  });
});

describe('stepCamera after a retry', () => {
  const crashed = { ...initialRide(1), z: 196, crashed: true };
  const settled = stepCamera(null, { phase: 'result', ride: crashed, crashMs: 5000 }, FRAME_MS);
  const fresh = initialRide(2);
  const riding = { phase: 'riding' as const, ride: fresh, crashMs: null };

  it('keeps her on screen from the first frame of the new run', () => {
    let camera = settled;
    for (let frame = 0; frame < 30; frame++) {
      camera = stepCamera(camera.chase, riding, FRAME_MS);
      const y = screenY(camera.view, [fresh.x, 1, -fresh.z]);
      expect(Math.abs(y)).toBeLessThan(1);
    }
  });

  it('cuts straight to the chase camera with reduced motion', () => {
    expect(stepCamera(settled.chase, riding, FRAME_MS, true).view).toEqual(chaseCamera(fresh));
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

describe('shakeView', () => {
  const view = chaseCamera({ ...initialRide(1), z: 50 });

  it('moves the camera and its aim together during the shake', () => {
    const shaken = shakeView(view, 40, false);
    const moved = shaken.position.map((v, i) => v - view.position[i]);
    const aimed = shaken.target.map((v, i) => v - view.target[i]);
    expect(Math.hypot(...moved)).toBeGreaterThan(0);
    for (const [i, v] of aimed.entries()) expect(v).toBeCloseTo(moved[i], 9);
  });

  it('leaves the view alone with reduced motion or after the shake', () => {
    expect(shakeView(view, 40, true)).toEqual(view);
    expect(shakeView(view, 500, false)).toEqual(view);
  });
});
