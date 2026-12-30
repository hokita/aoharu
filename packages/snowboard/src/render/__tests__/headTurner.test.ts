import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { headTurner } from '../headTurner.ts';

const TURN = Math.PI / 4;

function rig() {
  const body = new Object3D();
  const head = new Object3D();
  body.add(head);
  return { body, head };
}

const yaw = (head: Object3D) => 2 * Math.atan2(head.quaternion.y, head.quaternion.w);

describe('headTurner', () => {
  it('turns the head about the body up axis by the angle', () => {
    const { body, head } = rig();
    headTurner()(head, body, TURN);
    expect(yaw(head)).toBeCloseTo(TURN);
  });

  it('holds the same turn when the animation leaves the head untouched between frames', () => {
    const { body, head } = rig();
    const turn = headTurner();
    turn(head, body, TURN);
    turn(head, body, TURN);
    turn(head, body, TURN);
    expect(yaw(head)).toBeCloseTo(TURN);
  });

  it('turns from the new animated pose when the animation moves the head', () => {
    const { body, head } = rig();
    const turn = headTurner();
    turn(head, body, TURN);
    head.rotation.set(0, 0.2, 0);
    turn(head, body, TURN);
    expect(yaw(head)).toBeCloseTo(0.2 + TURN);
  });
});
