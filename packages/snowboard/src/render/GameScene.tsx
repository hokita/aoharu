import { useFrame } from '@react-three/fiber';
import { type RefObject, useRef } from 'react';
import type { Group } from 'three';

import { type ClipState, requestClip } from '../core/clips.ts';
import { type Game, startGame } from '../core/game.ts';
import { hudText } from '../core/hud.ts';
import type { InputFrame } from '../core/input.ts';
import { advance } from '../core/loop.ts';
import { groundSpeed } from '../core/ride.ts';
import { clipFor, type Phase } from '../core/run.ts';
import { blendRide, chaseCamera, riderYaw } from '../core/view.ts';
import { Course } from './Course.tsx';
import { MeshyRider } from './MeshyRider.tsx';
import type { InputSource } from './useInputFrame.ts';

const ignoreFinished = () => {};

export type Stepper = (game: Game, frame: InputFrame, start: boolean) => Game;

type Props = {
  input: InputSource;
  clips: ClipState;
  onClips: (next: ClipState) => void;
  phase: Phase;
  onPhase: (phase: Phase) => void;
  hud: RefObject<HTMLParagraphElement | null>;
  step: Stepper | null;
};

export function GameScene({ input, clips, onClips, phase, onPhase, hud, step }: Props) {
  const rider = useRef<Group>(null);
  const loop = useRef({ carry: 0, previous: startGame(), current: startGame() });

  useFrame(({ camera }, delta) => {
    const state = loop.current;
    const tick = advance(state.carry, delta);
    state.carry = tick.carry;
    for (let i = 0; step && i < tick.steps; i++) {
      state.previous = state.current;
      state.current = step(state.current, input.frame(), input.takeStart());
    }
    const shown = blendRide(state.previous.ride, state.current.ride, tick.alpha);
    const { x, y, z } = shown.position;
    rider.current?.position.set(x, y, z);
    rider.current?.rotation.set(0, riderYaw(shown.heading), 0);
    const view = chaseCamera(shown.position, shown.heading);
    camera.position.set(view.position.x, view.position.y, view.position.z);
    camera.lookAt(view.target.x, view.target.y, view.target.z);

    const { run, intent, ride } = state.current;
    const clip = clipFor(run, intent.edge);
    if (clip !== clips.clip) onClips(requestClip(clips, clip));
    if (run.phase !== phase) onPhase(run.phase);
    if (hud.current) hud.current.textContent = hudText(run.time, groundSpeed(ride.velocity));
  });

  return (
    <>
      <group ref={rider}>
        <MeshyRider state={clips} onFinished={ignoreFinished} />
      </group>
      <Course />
    </>
  );
}
