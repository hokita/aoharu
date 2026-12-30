import type { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { type ComponentRef, type RefObject, useEffect } from 'react';
import { type Object3D, Vector3 } from 'three';

import { type FocusPart, focusView, type Point, type RiderPoints } from '../core/inspect.ts';

export type FocusRequest = { part: FocusPart; asked: number };

type Controls = ComponentRef<typeof OrbitControls>;

function bonePoint(scene: Object3D, suffix: string): Point | null {
  let found: Object3D | undefined;
  scene.traverse((node) => {
    if (!found && node.name.endsWith(suffix)) found = node;
  });
  if (!found) return null;
  const { x, y, z } = found.getWorldPosition(new Vector3());
  return { x, y, z };
}

function riderPoints(scene: Object3D): RiderPoints | null {
  const head = bonePoint(scene, 'Head');
  const faceFront = bonePoint(scene, 'headfront');
  const chest = bonePoint(scene, 'Spine2');
  const hand = bonePoint(scene, 'RightHand');
  const left = bonePoint(scene, 'LeftFoot');
  const right = bonePoint(scene, 'RightFoot');
  if (!head || !faceFront || !chest || !hand || !left || !right) return null;
  return { head, faceFront, chest, hand, feet: [left, right] };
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

  useEffect(() => onReady(), [onReady]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    const points = riderPoints(scene);
    const view =
      request.part === 'body' || request.asked === 0 || !points
        ? home
        : focusView(request.part, points, camera.position.clone().sub(orbit.target));
    orbit.target.set(view.target.x, view.target.y, view.target.z);
    camera.position.set(view.position.x, view.position.y, view.position.z);
    orbit.update();
  }, [request, controls, home, scene, camera]);

  return null;
}
