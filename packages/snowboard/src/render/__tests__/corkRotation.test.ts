import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { corkRotation } from '../corkRotation.ts';

const up = (q: Quaternion) => new Vector3(0, 1, 0).applyQuaternion(q);
const TILT = Math.PI / 6;

describe('corkRotation', () => {
  it('is a plain flip about the side axis when the tilt is zero', () => {
    const plain = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.2);
    expect(corkRotation(1.2, 0, new Quaternion()).angleTo(plain)).toBeCloseTo(0, 6);
  });

  it('leaves her upright before the flip and after each whole turn, whatever the tilt', () => {
    expect(up(corkRotation(0, TILT, new Quaternion())).y).toBeCloseTo(1, 6);
    expect(up(corkRotation(2 * Math.PI, TILT, new Quaternion())).y).toBeCloseTo(1, 6);
  });

  it('carries her off to the side halfway round a tilted flip', () => {
    const halfway = up(corkRotation(Math.PI, TILT, new Quaternion()));
    expect(halfway.x).toBeCloseTo(Math.sin(2 * TILT), 6);
    expect(halfway.y).toBeCloseTo(-Math.cos(2 * TILT), 6);
  });
});
