import { type DirectionalLight, Frustum, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { initialRide, type Ride } from '../core/snow/ride';
import { HALF_WIDTH } from '../core/snow/tuning';
import { createSun, placeSun } from '../snow3d/shadows';

const airborne = (ride: Ride, y: number): Ride => ({
  ...ride,
  y,
  air: { vy: 0, spin: 0, armed: true, launched: true },
});

function shadowFrustum(sun: DirectionalLight): Frustum {
  const camera = sun.shadow.camera;
  camera.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

describe('placeSun', () => {
  const casters = (ride: Ride) => {
    const points: Vector3[] = [];
    for (const x of [-HALF_WIDTH - 3.4, -2, 0, 2, HALF_WIDTH + 3.4])
      for (const ahead of [-3, 0, 10, 20, 35])
        for (const y of [0, 4]) points.push(new Vector3(x, y, -(ride.z + ahead)));
    points.push(new Vector3(ride.x, ride.y + 2.3, -ride.z));
    return points;
  };

  it('covers every tree, rock and kicker from just behind the rider to 35 m ahead', () => {
    const sun = createSun();
    for (const ride of [
      { ...initialRide(1), z: 500 },
      { ...initialRide(1), z: 8000, x: -5 },
      airborne({ ...initialRide(1), z: 900, x: 3 }, 5),
    ]) {
      placeSun(sun, ride);
      const frustum = shadowFrustum(sun);
      for (const point of casters(ride)) expect(frustum.containsPoint(point)).toBe(true);
    }
  });

  it('lines the shadow box up with the course, so texels are not spent beside it', () => {
    const sun = createSun();
    placeSun(sun, { ...initialRide(1), z: 500 });
    const { left, right, top, bottom } = sun.shadow.camera;
    expect(sun.shadow.camera.up.toArray()).toEqual([0, 0, -1]);
    expect((right - left) * (top - bottom)).toBeLessThanOrEqual(24 * 48);
  });
});
