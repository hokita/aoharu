import type { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type ComponentRef, type RefObject, useEffect, useRef } from 'react';
import { Bone, Matrix4, type Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';

import {
  type FocusPart,
  focusTarget,
  focusView,
  followTurn,
  type Point,
  type RiderPoints,
} from '../core/inspect.ts';

export type FocusRequest = { part: FocusPart; asked: number };

type Controls = ComponentRef<typeof OrbitControls>;

type Bones = Record<
  keyof Omit<RiderPoints, 'feet' | 'faceForward' | 'faceUp'> | 'leftFoot' | 'rightFoot',
  Object3D
>;

type Rig = { bones: Bones; faceAxis: Vector3; upAxis: Vector3 };

const REST_FACE_FORWARD = new Vector3(0, 0, 1);
const REST_UP = new Vector3(0, 1, 0);

const BONE_SUFFIXES: Record<keyof Bones, string> = {
  head: 'Head',
  faceFront: 'headfront',
  chest: 'Spine2',
  hand: 'RightHand',
  leftFoot: 'LeftFoot',
  rightFoot: 'RightFoot',
};

function restAxis(scene: Object3D, head: Object3D, axis: Vector3): Vector3 {
  if (!(head instanceof Bone)) return axis.clone();
  let inverse: Matrix4 | undefined;
  scene.traverse((node) => {
    if (inverse || !(node instanceof SkinnedMesh)) return;
    const index = node.skeleton.bones.indexOf(head);
    if (index >= 0) inverse = node.skeleton.boneInverses[index];
  });
  if (!inverse) return axis.clone();
  const rest = new Quaternion();
  new Matrix4().copy(inverse).invert().decompose(new Vector3(), rest, new Vector3());
  return axis.clone().applyQuaternion(rest.invert());
}

function findRig(scene: Object3D): Rig | null {
  const bones = findBones(scene);
  if (!bones) return null;
  return {
    bones,
    faceAxis: restAxis(scene, bones.head, REST_FACE_FORWARD),
    upAxis: restAxis(scene, bones.head, REST_UP),
  };
}

function findBones(scene: Object3D): Bones | null {
  const found: Partial<Bones> = {};
  scene.traverse((node) => {
    for (const [key, suffix] of Object.entries(BONE_SUFFIXES)) {
      const name = key as keyof Bones;
      if (!found[name] && node.name.endsWith(suffix)) found[name] = node;
    }
  });
  const { head, faceFront, chest, hand, leftFoot, rightFoot } = found;
  if (!head || !faceFront || !chest || !hand || !leftFoot || !rightFoot) return null;
  return { head, faceFront, chest, hand, leftFoot, rightFoot };
}

function point(node: Object3D): Point {
  const { x, y, z } = node.getWorldPosition(new Vector3());
  return { x, y, z };
}

function rotatedAxis(axis: Vector3, turn: Quaternion): Point {
  const { x, y, z } = axis.clone().applyQuaternion(turn);
  return { x, y, z };
}

function riderPoints({ bones, faceAxis, upAxis }: Rig): RiderPoints {
  const turn = bones.head.getWorldQuaternion(new Quaternion());
  return {
    head: point(bones.head),
    faceFront: point(bones.faceFront),
    faceForward: rotatedAxis(faceAxis, turn),
    faceUp: rotatedAxis(upAxis, turn),
    chest: point(bones.chest),
    hand: point(bones.hand),
    feet: [point(bones.leftFoot), point(bones.rightFoot)],
  };
}

type Props = {
  request: FocusRequest;
  controls: RefObject<Controls | null>;
  home: { target: Point; position: Point };
  onReady: () => void;
};

export function Focus({ request, controls, home, onReady }: Props) {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const bones = useRef<Rig | null>(null);
  const facing = useRef<Point | null>(null);

  useEffect(() => onReady(), [onReady]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    bones.current = findRig(scene);
    const found = bones.current;
    facing.current = found ? riderPoints(found).faceForward : null;
    const view =
      request.part === 'body' || request.asked === 0 || !found
        ? home
        : focusView(request.part, riderPoints(found));
    orbit.target.set(view.target.x, view.target.y, view.target.z);
    camera.position.set(view.position.x, view.position.y, view.position.z);
    orbit.update();
  }, [request, controls, home, scene, camera]);

  useFrame(() => {
    const orbit = controls.current;
    const found = bones.current;
    if (!orbit || !found || request.part === 'body' || request.asked === 0) return;
    const points = riderPoints(found);
    const next = focusTarget(request.part, points);
    const shift = new Vector3(next.x, next.y, next.z).sub(orbit.target);
    orbit.target.add(shift);
    camera.position.add(shift);
    const from = facing.current;
    facing.current = points.faceForward;
    if (request.part !== 'face' || !from) return;
    const { x, y, z } = camera.position.clone().sub(orbit.target);
    const turned = followTurn({ x, y, z }, from, points.faceForward);
    camera.position.set(
      orbit.target.x + turned.x,
      orbit.target.y + turned.y,
      orbit.target.z + turned.z,
    );
    camera.lookAt(orbit.target);
  });

  return null;
}
