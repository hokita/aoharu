import type { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type ComponentRef, type RefObject, useEffect, useRef } from 'react';
import { type Object3D, Vector3 } from 'three';

import {
  type FocusPart,
  focusTarget,
  focusView,
  type Point,
  type RiderPoints,
} from '../core/inspect.ts';

export type FocusRequest = { part: FocusPart; asked: number };

type Controls = ComponentRef<typeof OrbitControls>;

type Bones = Record<keyof Omit<RiderPoints, 'feet'> | 'leftFoot' | 'rightFoot', Object3D>;

const BONE_SUFFIXES: Record<keyof Bones, string> = {
  head: 'Head',
  faceFront: 'headfront',
  chest: 'Spine2',
  hand: 'RightHand',
  leftFoot: 'LeftFoot',
  rightFoot: 'RightFoot',
};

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

function riderPoints(bones: Bones): RiderPoints {
  return {
    head: point(bones.head),
    faceFront: point(bones.faceFront),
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
  const bones = useRef<Bones | null>(null);

  useEffect(() => onReady(), [onReady]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    bones.current = findBones(scene);
    const found = bones.current;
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
    const next = focusTarget(request.part, riderPoints(found));
    const shift = new Vector3(next.x, next.y, next.z).sub(orbit.target);
    orbit.target.add(shift);
    camera.position.add(shift);
  });

  return null;
}
