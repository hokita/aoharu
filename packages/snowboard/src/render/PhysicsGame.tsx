import { Physics, useRapier } from '@react-three/rapier';
import { type ComponentProps, useEffect, useState } from 'react';

import { segmentWindow } from '../core/course.ts';
import { controlStep, type Game, observeStep } from '../core/game.ts';
import type { Stepper } from '../core/gameLoop.ts';
import type { InputFrame } from '../core/input.ts';
import { STEP_SECONDS } from '../core/loop.ts';
import { SLOPE_GRAVITY, startRide } from '../core/ride.ts';
import type { StepClock } from '../core/stepClock.ts';
import {
  applyCommand,
  courseWindow,
  createCourse,
  createRider,
  observe,
} from '../physics/world.ts';
import { GameScene } from './GameScene.tsx';

type SceneProps = Omit<ComponentProps<typeof GameScene>, 'step'>;
type Props = SceneProps & { onReady: () => void; clock: StepClock };

const GRAVITY: [number, number, number] = [SLOPE_GRAVITY.x, SLOPE_GRAVITY.y, SLOPE_GRAVITY.z];

function PhysicsScene({ onReady, clock, journal, ...props }: Props) {
  const { world, rapier } = useRapier();
  const [step, setStep] = useState<Stepper | null>(null);

  useEffect(() => {
    world.timestep = STEP_SECONDS;
    const course = createCourse(rapier, world);
    const start = startRide().position;
    const rider = createRider(rapier, world, start);
    const { first, last } = segmentWindow(start.z);
    course.show(first, last);
    let shownFirst = first;
    applyCommand(rider, { velocity: { x: 0, y: 0, z: 0 }, place: null, hold: true });
    world.step();
    setStep(() => (game: Game, frame: InputFrame, pressed: boolean) => {
      const before = performance.now();
      const shown = courseWindow(game);
      course.show(shown.first, shown.last, shown.budget);
      if (shown.first !== shownFirst) {
        shownFirst = shown.first;
        journal?.note('segment', before);
      }
      const control = controlStep(game, frame, pressed, STEP_SECONDS);
      applyCommand(rider, control.command);
      world.step();
      const observed = observe(rapier, world, rider, course.obstacles);
      const after = performance.now();
      clock.record(after - before);
      journal?.physics(after - before, before);
      return observeStep(control.game, observed, STEP_SECONDS);
    });
    onReady();
    return () => setStep(null);
  }, [world, rapier, onReady, clock, journal]);

  return <GameScene {...props} journal={journal} step={step} />;
}

export default function PhysicsGame(props: Props) {
  return (
    <Physics paused gravity={GRAVITY} timeStep={STEP_SECONDS}>
      <PhysicsScene {...props} />
    </Physics>
  );
}
