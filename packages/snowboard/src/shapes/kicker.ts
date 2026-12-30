import { type BufferGeometry, ExtrudeGeometry, Shape } from 'three';

import { KICKER } from '../core/course.ts';

const KICKER_STEPS = 16;

export function kickerGeometry(): BufferGeometry {
  const profile = new Shape();
  profile.moveTo(0, 0);
  for (let i = 1; i <= KICKER_STEPS; i++) {
    const t = i / KICKER_STEPS;
    profile.lineTo(t * KICKER.length, KICKER.height * t * t);
  }
  profile.lineTo(KICKER.length, 0);
  profile.closePath();
  return new ExtrudeGeometry(profile, { depth: KICKER.width, bevelEnabled: false })
    .rotateY(-Math.PI / 2)
    .translate(KICKER.width / 2, 0, 0);
}
