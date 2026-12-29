import { Box3, Matrix4, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { RAMP_HEIGHT, RAMP_LENGTH, RAMP_WIDTH } from '../core/snow/tuning';
import { createRamps, placeRamps, RAMP_CAPACITY } from '../snow3d/ramps';

describe('createRamps', () => {
  it('draws nothing until kickers are placed, and is never culled as a moving window', () => {
    const mesh = createRamps();
    expect(mesh.count).toBe(0);
    expect(mesh.frustumCulled).toBe(false);
  });

  it('is one wedge 2.4 m wide, 5 m long behind the lip and 0.9 m high', () => {
    const box = new Box3().setFromObject(new Mesh(createRamps().geometry));
    const size = box.getSize(new Vector3());
    expect(size.x).toBeCloseTo(RAMP_WIDTH);
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeGreaterThanOrEqual(RAMP_HEIGHT);
    expect(box.max.y).toBeLessThan(RAMP_HEIGHT + 0.15);
    expect(box.max.z).toBeCloseTo(RAMP_LENGTH);
    expect(box.min.z).toBeGreaterThan(-0.5);
  });

  it('paints the lip in a second colour inside the same draw call', () => {
    const colours = createRamps().geometry.getAttribute('color');
    const seen = new Set<string>();
    for (let i = 0; i < colours.count; i++) {
      seen.add([colours.getX(i), colours.getY(i), colours.getZ(i)].map((c) => c.toFixed(2)).join());
    }
    expect(seen.size).toBe(2);
  });
});

describe('placeRamps', () => {
  it('puts each kicker lip at its course position', () => {
    const mesh = createRamps();
    placeRamps(mesh, [
      { x: 1.5, z: 200 },
      { x: -2, z: 320 },
    ]);
    expect(mesh.count).toBe(2);
    const matrix = new Matrix4();
    mesh.getMatrixAt(1, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([-2, 0, -320]);
  });

  it('draws at most its capacity and goes back to nothing', () => {
    const mesh = createRamps();
    placeRamps(
      mesh,
      Array.from({ length: RAMP_CAPACITY + 3 }, (_, i) => ({ x: 0, z: 100 * i })),
    );
    expect(mesh.count).toBe(RAMP_CAPACITY);
    placeRamps(mesh, []);
    expect(mesh.count).toBe(0);
  });
});
