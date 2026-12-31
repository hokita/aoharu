import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { type AnimationAction, type Object3D, Vector3 } from 'three';

import { boardPose } from '../core/boardPose.ts';
import { CLIPS, type ClipName, type ClipState, isGrabClip, liveShares } from '../core/clips.ts';
import { easeGaze, gazeTarget, splitTurn, turnsUpperBody } from '../core/gaze.ts';
import { modelUrl } from '../core/modelUrl.ts';
import { clipRoll, extraLean, levelFeet, placeLevelled, type Riding } from '../core/riderPose.ts';
import { clipBlender } from './clipActions.ts';
import { keepRiderDrawn } from './riderCulling.ts';
import { applyRiderEnvironment, riderEnvironment } from './riderEnvironment.ts';
import { withKtx2 } from './riderLoader.ts';
import { applyRiderRim } from './riderRimMaterial.ts';
import { type FaceMarkers, faceYaw, upperBodyTurner } from './upperBodyTurner.ts';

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
  riding?: RefObject<Riding>;
  jumpScale?: RefObject<number>;
  spinRate?: RefObject<number>;
  landingImpact?: RefObject<number>;
};

type Bones = {
  back: Object3D;
  front: Object3D;
  spine: Object3D[];
  neck: Object3D;
  head: Object3D;
  markers: FaceMarkers;
};

const SPINE_BONES = ['Spine', 'Spine1', 'Spine2'];

const ORIGIN = { x: 0, y: 0, z: 0 };

export function MeshyRider({
  state,
  onFinished,
  lean,
  carve,
  riding,
  jumpScale,
  spinRate,
  landingImpact,
}: Props) {
  const renderer = useThree((three) => three.gl);
  const rider = useGLTF(RIDER_URL, true, true, withKtx2(renderer));
  const board = useGLTF(BOARD_URL);
  const group = useRef<Object3D>(null);
  const roll = useRef<Object3D>(null);
  const { actions, mixer } = useAnimations(rider.animations, rider.scene);
  const playing = useRef<ClipName | null>(null);
  const bones = useRef<Bones | null>(null);
  const points = useRef({ back: new Vector3(), front: new Vector3(), head: new Vector3() });
  const [turner] = useState(upperBodyTurner);
  const [blender] = useState(clipBlender);
  const gaze = useRef(0);

  useEffect(() => {
    applyRiderRim(rider.scene);
    keepRiderDrawn(rider.scene);
    const head = findBone(rider.scene, 'Head');
    bones.current = {
      back: findBone(rider.scene, 'RightFoot'),
      front: findBone(rider.scene, 'LeftFoot'),
      spine: SPINE_BONES.map((name) => findBone(rider.scene, name)),
      neck: findBone(rider.scene, 'Neck'),
      head,
      markers: {
        left: findBone(rider.scene, 'LeftArm'),
        right: findBone(rider.scene, 'RightArm'),
        head,
        face: findBone(rider.scene, 'headfront'),
      },
    };
  }, [rider.scene]);

  useEffect(() => {
    const environment = riderEnvironment(renderer);
    applyRiderEnvironment(rider.scene, environment.texture);
    return () => environment.dispose();
  }, [renderer, rider.scene]);

  useEffect(() => {
    const jump = actions.jump;
    if (jump) jump.timeScale = state.clip === 'jump' && jumpScale ? jumpScale.current : 1;
    blender.switchClip(actions, playing.current, state.clip);
    playing.current = state.clip;
  }, [actions, state, jumpScale, blender]);

  useEffect(() => {
    const finished = (event: { action: AnimationAction }) => {
      const clip = CLIPS.find((name) => actions[name] === event.action);
      if (clip) onFinished(clip);
    };
    mixer.addEventListener('finished', finished);
    return () => mixer.removeEventListener('finished', finished);
  }, [actions, mixer, onFinished]);

  useFrame((_, delta) => {
    blender.step(
      actions,
      delta,
      liveShares(state.clip, carve?.current ?? null, landingImpact?.current ?? null),
    );
    const parent = group.current;
    const found = bones.current;
    if (!found || !parent) return;
    if (carve) {
      const stance = riding?.current ?? 'regular';
      const edge = stance === 'switch' ? -carve.current : carve.current;
      const grabbing = isGrabClip(state.clip);
      const target = gazeTarget(edge, stance, spinRate?.current ?? 0, grabbing);
      gaze.current = easeGaze(gaze.current, target, delta);
      if (turnsUpperBody(gaze.current, grabbing)) turnUpperBody(found, parent, gaze.current);
    }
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

  function turnUpperBody(found: Bones, parent: Object3D, angle: number): void {
    const chain = [...found.spine, found.neck, found.head];
    turner.restore(chain);
    parent.updateMatrixWorld(true);
    const turn = splitTurn(angle, faceYaw(parent, found.markers));
    for (const bone of found.spine) turner.turn(bone, parent, turn.spine / found.spine.length);
    turner.turn(found.neck, parent, turn.neck);
    turner.turn(found.head, parent, turn.head);
  }

  return (
    <group ref={roll}>
      <group ref={group}>
        <primitive object={rider.scene} />
        <primitive object={board.scene} />
      </group>
    </group>
  );
}
