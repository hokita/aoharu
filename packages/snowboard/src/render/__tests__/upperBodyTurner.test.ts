import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { faceYaw, upperBodyTurner } from '../upperBodyTurner.ts';

const TURN = Math.PI / 4;

function rig() {
  const body = new Object3D();
  const spine = new Object3D();
  const head = new Object3D();
  body.add(spine);
  spine.add(head);
  return { body, spine, head };
}

const yaw = (bone: Object3D) => 2 * Math.atan2(bone.quaternion.y, bone.quaternion.w);

describe('upperBodyTurner', () => {
  it('turns each bone about the body up axis by its angle', () => {
    const { body, spine, head } = rig();
    const turner = upperBodyTurner();
    turner.restore([spine, head]);
    turner.turn(spine, body, TURN);
    turner.turn(head, body, -TURN / 2);
    expect(yaw(spine)).toBeCloseTo(TURN);
    expect(yaw(head)).toBeCloseTo(-TURN / 2);
  });

  it('holds the same turn when the animation leaves the bones untouched between frames', () => {
    const { body, spine, head } = rig();
    const turner = upperBodyTurner();
    for (let frame = 0; frame < 3; frame += 1) {
      turner.restore([spine, head]);
      turner.turn(spine, body, TURN);
      turner.turn(head, body, TURN);
    }
    expect(yaw(spine)).toBeCloseTo(TURN);
    expect(yaw(head)).toBeCloseTo(TURN);
  });

  it('gives back the animated pose on restore, so the clip can be measured', () => {
    const { body, spine, head } = rig();
    const turner = upperBodyTurner();
    turner.restore([spine, head]);
    turner.turn(head, body, TURN);
    turner.restore([spine, head]);
    expect(yaw(head)).toBeCloseTo(0);
  });

  it('turns from the new animated pose when the animation moves a bone', () => {
    const { body, spine, head } = rig();
    const turner = upperBodyTurner();
    turner.restore([spine, head]);
    turner.turn(head, body, TURN);
    head.rotation.set(0, 0.2, 0);
    turner.restore([spine, head]);
    turner.turn(head, body, TURN);
    expect(yaw(head)).toBeCloseTo(0.2 + TURN);
  });
});

describe('faceYaw', () => {
  function marker(parent: Object3D, x: number, y: number, z: number) {
    const node = new Object3D();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  it('measures how far the face turns from the chest about the body up axis', () => {
    const body = new Object3D();
    const left = marker(body, 0.2, 1.4, 0);
    const right = marker(body, -0.2, 1.4, 0);
    const head = marker(body, 0, 1.6, 0);
    const turned = Math.PI / 6;
    const face = marker(body, 0.1 * Math.sin(turned), 1.6, 0.1 * Math.cos(turned));
    body.rotation.set(0.3, 1.1, 0);
    body.updateMatrixWorld(true);
    expect(faceYaw(body, { left, right, head, face })).toBeCloseTo(turned, 5);
  });

  it('gives the other sign when the face turns the other way', () => {
    const body = new Object3D();
    const left = marker(body, 0.2, 1.4, 0);
    const right = marker(body, -0.2, 1.4, 0);
    const head = marker(body, 0, 1.6, 0);
    const face = marker(body, -0.05, 1.6, 0.1);
    body.updateMatrixWorld(true);
    expect(faceYaw(body, { left, right, head, face })).toBeCloseTo(-Math.atan2(0.05, 0.1), 5);
  });
});
