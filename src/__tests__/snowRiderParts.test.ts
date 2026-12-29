import { type Bone, Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { BOARD_LENGTH, RIDER_BONES, shoulderOf } from '../core/snow/riderBones';
import { POSES, type PoseTarget } from '../core/snow/riderPose';
import type { Vec3 } from '../core/snow/vec';
import { buildRider, type RiderView } from '../snow3d/rider/buildRider';
import { RIDER_PALETTE, RIDER_PARTS } from '../snow3d/rider/parts';

const build = () => buildRider(RIDER_PALETTE, { face: new Texture(), board: new Texture() });
const STILL = { tMs: 0, dtMs: 16, still: true };

function inRoot(rider: RiderView, bone: Bone): Vec3 {
  const world = bone.getWorldPosition(new Vector3());
  const local = rider.bone('root').worldToLocal(world);
  return [local.x, local.y, local.z];
}

function posed(pose: PoseTarget): RiderView {
  const rider = build();
  rider.apply(pose, STILL);
  return rider;
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('rider parts', () => {
  it('stays within 3,200 triangles with the face patch and board', () => {
    expect(build().triangles).toBeLessThanOrEqual(3200);
  });

  it('hangs every part on a bone of the skeleton', () => {
    const names = new Set(RIDER_BONES.map((bone) => bone.name));
    for (const part of RIDER_PARTS) expect(names.has(part.bone)).toBe(true);
  });

  it('textures only the face patch and the board', () => {
    const textured: string[] = [];
    build().group.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if ('map' in node.material && node.material.map !== null) textured.push(node.name);
    });
    expect(textured.sort()).toEqual(['board', 'face']);
  });
});

describe('rider.apply', () => {
  it('puts the result hands within 5 cm of the hip and the board top edge', () => {
    const rider = posed(POSES.result);
    const { left, right } = POSES.result.hands;
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(distance(inRoot(rider, rider.bone('handL')), left ?? [0, 0, 0])).toBeLessThan(0.05);
    expect(distance(inRoot(rider, rider.bone('handR')), right ?? [0, 0, 0])).toBeLessThan(0.05);
  });

  it('raises the near hand above the shoulder for the title wave', () => {
    const rider = posed(POSES.title);
    expect(inRoot(rider, rider.bone('handR'))[1]).toBeGreaterThan(shoulderOf(POSES.title, 'R')[1]);
  });

  it('keeps both boots on the board while riding', () => {
    for (const pose of [POSES.ride, POSES.carveRight, POSES.carveLeft, POSES.tuck]) {
      const rider = posed(pose);
      const left = inRoot(rider, rider.bone('ankleL'));
      const right = inRoot(rider, rider.bone('ankleR'));
      expect(distance(left, [0, 0.09, -pose.stance])).toBeLessThan(0.01);
      expect(distance(right, [0, 0.09, pose.stance])).toBeLessThan(0.01);
    }
  });

  it('stands the board upright beside her on the result', () => {
    const rider = posed(POSES.result);
    const top = new Vector3(0, 0, -BOARD_LENGTH / 2).applyQuaternion(rider.board.quaternion);
    expect(top.y).toBeGreaterThan(0.75);
  });

  it('lays the board flat under her while riding', () => {
    const rider = posed(POSES.ride);
    expect(rider.board.rotation.x).toBe(0);
    expect(rider.board.position.y).toBeLessThan(0.05);
  });

  it('pushes the goggles up on the title and down while riding', () => {
    expect(posed(POSES.title).bone('goggles').rotation.z).toBeGreaterThan(0.5);
    expect(posed(POSES.ride).bone('goggles').rotation.z).toBe(0);
  });

  it('turns and leans the whole rider with the pose', () => {
    const rider = posed(POSES.carveRight);
    expect(rider.bone('root').rotation.z).toBeCloseTo(-0.38);
    expect(rider.bone('root').rotation.y).toBeCloseTo(-0.32);
  });
});

describe('rider.apply secondary motion', () => {
  const ponytailAt = (tMs: number, still: boolean) => {
    const rider = build();
    rider.apply(POSES.ride, { tMs, dtMs: 16, still });
    return rider.bone('pony1').rotation.x;
  };

  it('sways the ponytail over time with motion on', () => {
    expect(ponytailAt(100, false)).not.toBeCloseTo(ponytailAt(400, false), 4);
  });

  it('holds the ponytail still with reduced motion', () => {
    expect(ponytailAt(100, true)).toBe(ponytailAt(400, true));
  });
});

describe('rider.dispose', () => {
  it('frees the face and board textures', () => {
    const maps = { face: new Texture(), board: new Texture() };
    const freed: string[] = [];
    maps.face.addEventListener('dispose', () => freed.push('face'));
    maps.board.addEventListener('dispose', () => freed.push('board'));
    buildRider(RIDER_PALETTE, maps).dispose();
    expect(freed.sort()).toEqual(['board', 'face']);
  });

  it('frees the skeleton', () => {
    const rider = build();
    const skinned: SkinnedMesh[] = [];
    rider.group.traverse((node) => {
      if (node instanceof SkinnedMesh) skinned.push(node);
    });
    for (const mesh of skinned) mesh.skeleton.computeBoneTexture();
    rider.dispose();
    for (const mesh of skinned) expect(mesh.skeleton.boneTexture).toBeNull();
  });
});
