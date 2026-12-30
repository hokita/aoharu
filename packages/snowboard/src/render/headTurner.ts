import { type Object3D, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);

export function headTurner() {
  const animated = new Quaternion();
  const shown = new Quaternion();
  let turned = false;
  return (head: Object3D, body: Object3D, angle: number): void => {
    if (turned && head.quaternion.equals(shown)) head.quaternion.copy(animated);
    else animated.copy(head.quaternion);
    const toHead = head.getWorldQuaternion(new Quaternion()).invert();
    const axis = UP.clone()
      .applyQuaternion(body.getWorldQuaternion(new Quaternion()))
      .applyQuaternion(toHead);
    head.quaternion.multiply(new Quaternion().setFromAxisAngle(axis.normalize(), angle));
    shown.copy(head.quaternion);
    turned = true;
  };
}
