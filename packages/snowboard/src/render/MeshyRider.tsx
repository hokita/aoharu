import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import { type AnimationAction, type Object3D, Quaternion, Vector3 } from 'three';

import { boardPose } from '../core/boardPose.ts';
import { CLIPS, type ClipName, type ClipState, carveWeights } from '../core/clips.ts';
import { modelUrl } from '../core/modelUrl.ts';
import { clipRoll, extraLean, headTurn, levelFeet, placeLevelled } from '../core/riderPose.ts';
import { blendCarve, switchClip } from './clipActions.ts';

const RIDER_URL = modelUrl(import.meta.env.BASE_URL, 'models/meshy/rider.glb', __MODEL_VERSIONS__);
const BOARD_URL = modelUrl(import.meta.env.BASE_URL, 'models/meshy/board.glb', __MODEL_VERSIONS__);

function findBone(root: Object3D, suffix: string): Object3D {
  let found: Object3D | undefined;
  root.traverse((node) => {
    if (!found && node.name.endsWith(suffix)) found = node;
  });
  if (!found) throw new Error(`rider.glb has no ${suffix} bone`);
  return found;
}

type Props = {
  state: ClipState;
  onFinished: (clip: ClipName) => void;
  lean?: RefObject<number>;
  carve?: RefObject<number>;
  jumpScale?: RefObject<number>;
};

const ORIGIN = { x: 0, y: 0, z: 0 };
const UP = new Vector3(0, 1, 0);

function turnHead(head: Object3D, body: Object3D, angle: number): void {
  const toHead = head.getWorldQuaternion(new Quaternion()).invert();
  const axis = UP.clone()
    .applyQuaternion(body.getWorldQuaternion(new Quaternion()))
    .applyQuaternion(toHead);
  head.quaternion.multiply(new Quaternion().setFromAxisAngle(axis.normalize(), angle));
}

export function MeshyRider({ state, onFinished, lean, carve, jumpScale }: Props) {
  const rider = useGLTF(RIDER_URL);
  const board = useGLTF(BOARD_URL);
  const group = useRef<Object3D>(null);
  const roll = useRef<Object3D>(null);
  const { actions, mixer } = useAnimations(rider.animations, rider.scene);
  const playing = useRef<ClipName | null>(null);
  const bones = useRef<{ back: Object3D; front: Object3D; head: Object3D } | null>(null);
  const points = useRef({ back: new Vector3(), front: new Vector3(), head: new Vector3() });

  useEffect(() => {
    bones.current = {
      back: findBone(rider.scene, 'RightFoot'),
      front: findBone(rider.scene, 'LeftFoot'),
      head: findBone(rider.scene, 'Head'),
    };
  }, [rider.scene]);

  useEffect(() => {
    const jump = actions.jump;
    if (jump) jump.timeScale = state.clip === 'jump' && jumpScale ? jumpScale.current : 1;
    switchClip(actions, playing.current, state.clip);
    playing.current = state.clip;
  }, [actions, state, jumpScale]);

  useEffect(() => {
    const finished = (event: { action: AnimationAction }) => {
      const clip = CLIPS.find((name) => actions[name] === event.action);
      if (clip) onFinished(clip);
    };
    mixer.addEventListener('finished', finished);
    return () => mixer.removeEventListener('finished', finished);
  }, [actions, mixer, onFinished]);

  useFrame(() => {
    if (carve && state.clip === 'stance') blendCarve(actions, carveWeights(carve.current));
    const parent = group.current;
    const found = bones.current;
    if (!found || !parent) return;
    if (carve) turnHead(found.head, parent, headTurn(carve.current));
    const { back, front, head } = points.current;
    parent.worldToLocal(found.back.getWorldPosition(back));
    parent.worldToLocal(found.front.getWorldPosition(front));
    const pose = boardPose(back, front);
    board.scene.position.set(pose.position.x, pose.position.y, pose.position.z);
    board.scene.rotation.set(0, pose.yaw, pose.pitch, 'YZX');
    if (!lean) return;
    const levelled = levelFeet(back, front);
    const shift = placeLevelled(levelled, ORIGIN);
    parent.rotation.set(0, -levelled.yaw, -levelled.pitch, 'ZYX');
    parent.position.set(shift.x, shift.y, shift.z);
    parent.worldToLocal(found.head.getWorldPosition(head));
    roll.current?.rotation.set(extraLean(lean.current, clipRoll(levelled, head)), 0, 0);
  });

  return (
    <group ref={roll}>
      <group ref={group}>
        <primitive object={rider.scene} />
        <primitive object={board.scene} />
      </group>
    </group>
  );
}
