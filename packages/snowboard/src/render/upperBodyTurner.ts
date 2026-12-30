import { type Object3D, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);

type Pose = { animated: Quaternion; shown: Quaternion | null };

export type FaceMarkers = { left: Object3D; right: Object3D; head: Object3D; face: Object3D };

export function upperBodyTurner() {
  const poses = new Map<Object3D, Pose>();
  return {
    restore(bones: Object3D[]): void {
      for (const bone of bones) {
        const pose = poses.get(bone);
        if (pose?.shown && bone.quaternion.equals(pose.shown)) bone.quaternion.copy(pose.animated);
        else poses.set(bone, { animated: bone.quaternion.clone(), shown: null });
      }
    },
    turn(bone: Object3D, body: Object3D, angle: number): void {
      const toBone = bone.getWorldQuaternion(new Quaternion()).invert();
      const axis = UP.clone()
        .applyQuaternion(body.getWorldQuaternion(new Quaternion()))
        .applyQuaternion(toBone)
        .normalize();
      bone.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, angle));
      bone.updateMatrixWorld(true);
      const pose = poses.get(bone);
      if (pose) pose.shown = bone.quaternion.clone();
    },
  };
}

function flatInBody(body: Object3D, node: Object3D): Vector3 {
  const point = body.worldToLocal(node.getWorldPosition(new Vector3()));
  point.y = 0;
  return point;
}

export function faceYaw(body: Object3D, { left, right, head, face }: FaceMarkers): number {
  const across = flatInBody(body, left).sub(flatInBody(body, right));
  const chest = UP.clone().cross(across).normalize();
  const look = flatInBody(body, face).sub(flatInBody(body, head)).normalize();
  if (chest.dot(look) < 0) chest.negate();
  return Math.atan2(chest.clone().cross(look).y, chest.dot(look));
}
