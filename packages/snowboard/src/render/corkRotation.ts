import { Quaternion, Vector3 } from 'three';

const SIDE = new Vector3(1, 0, 0);
const TRAVEL = new Vector3(0, 0, 1);
const tilt = new Quaternion();
const untilt = new Quaternion();

export function corkRotation(pitch: number, tiltAngle: number, target: Quaternion): Quaternion {
  tilt.setFromAxisAngle(TRAVEL, tiltAngle);
  untilt.setFromAxisAngle(TRAVEL, -tiltAngle);
  return target.setFromAxisAngle(SIDE, pitch).premultiply(tilt).multiply(untilt);
}
