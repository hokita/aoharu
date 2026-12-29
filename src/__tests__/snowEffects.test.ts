import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { seeded } from '../core/snow/random';
import { initialRide } from '../core/snow/ride';
import { SPRAY_CAPACITY, SPRAY_START, stepSpray } from '../core/snow/spray';
import { createBreath, createSpray, placeBreath, placeSpray } from '../snow3d/effects';

describe('spray mesh', () => {
  it('holds 40 chips and draws only the live ones', () => {
    const mesh = createSpray();
    expect(mesh.instanceMatrix.count).toBe(SPRAY_CAPACITY);
    const state = stepSpray(
      SPRAY_START,
      { phase: 'result', ride: { ...initialRide(1), crashed: true }, still: false },
      16,
      seeded(1),
    );
    placeSpray(mesh, state.chips);
    expect(mesh.count).toBe(state.chips.length);
    const first = new Vector3().setFromMatrixPosition(mesh.getMatrixAt(0, new Matrix4()));
    expect(first.x).toBeCloseTo(state.chips[0].x);
    expect(first.z).toBeCloseTo(state.chips[0].z);
  });

  it('is never culled as the chips move with her', () => {
    expect(createSpray().frustumCulled).toBe(false);
  });
});

describe('breath mesh', () => {
  it('draws one puff per entry and none when the list is empty', () => {
    const mesh = createBreath();
    placeBreath(mesh, [{ offset: [0.3, 0, 0.1], scale: 0.05 }]);
    expect(mesh.count).toBe(1);
    placeBreath(mesh, []);
    expect(mesh.count).toBe(0);
  });
});
