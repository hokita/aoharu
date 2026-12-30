import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type AnimationAction, LoopOnce, LoopRepeat, type Object3D, Vector3 } from 'three';

import { boardPose } from '../core/boardPose.ts';
import {
  CLIPS,
  type ClipName,
  type ClipState,
  CROSS_FADE_SECONDS,
  playback,
} from '../core/clips.ts';

const MODELS = `${import.meta.env.BASE_URL}models/meshy`;
const RIDER_URL = `${MODELS}/rider.glb`;
const BOARD_URL = `${MODELS}/board.glb`;

function findBone(root: Object3D, suffix: string): Object3D {
  let found: Object3D | undefined;
  root.traverse((node) => {
    if (!found && node.name.endsWith(suffix)) found = node;
  });
  if (!found) throw new Error(`rider.glb has no ${suffix} bone`);
  return found;
}

function start(action: AnimationAction, clip: ClipName): AnimationAction {
  const mode = playback(clip);
  action.reset();
  action.setLoop(mode === 'loop' ? LoopRepeat : LoopOnce, Number.POSITIVE_INFINITY);
  action.clampWhenFinished = mode !== 'loop';
  return action.fadeIn(CROSS_FADE_SECONDS).play();
}

type Props = { state: ClipState; onFinished: (clip: ClipName) => void };

export function MeshyRider({ state, onFinished }: Props) {
  const rider = useGLTF(RIDER_URL);
  const board = useGLTF(BOARD_URL);
  const group = useRef<Object3D>(null);
  const { actions, mixer } = useAnimations(rider.animations, rider.scene);
  const playing = useRef<AnimationAction | null>(null);
  const feet = useRef<{ back: Object3D; front: Object3D } | null>(null);
  const points = useRef({ back: new Vector3(), front: new Vector3() });

  useEffect(() => {
    feet.current = {
      back: findBone(rider.scene, 'RightFoot'),
      front: findBone(rider.scene, 'LeftFoot'),
    };
  }, [rider.scene]);

  useEffect(() => {
    const next = actions[state.clip];
    if (!next) return;
    const previous = playing.current;
    start(next, state.clip);
    if (previous && previous !== next) previous.fadeOut(CROSS_FADE_SECONDS);
    playing.current = next;
  }, [actions, state]);

  useEffect(() => {
    const finished = (event: { action: AnimationAction }) => {
      const clip = CLIPS.find((name) => actions[name] === event.action);
      if (clip) onFinished(clip);
    };
    mixer.addEventListener('finished', finished);
    return () => mixer.removeEventListener('finished', finished);
  }, [actions, mixer, onFinished]);

  useFrame(() => {
    const parent = group.current;
    if (!feet.current || !parent) return;
    const { back, front } = points.current;
    parent.worldToLocal(feet.current.back.getWorldPosition(back));
    parent.worldToLocal(feet.current.front.getWorldPosition(front));
    const pose = boardPose(back, front);
    board.scene.position.set(pose.position.x, pose.position.y, pose.position.z);
    board.scene.rotation.set(0, pose.yaw, pose.pitch, 'YZX');
  });

  return (
    <group ref={group}>
      <primitive object={rider.scene} />
      <primitive object={board.scene} />
    </group>
  );
}
