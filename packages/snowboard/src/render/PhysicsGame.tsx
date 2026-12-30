import { Physics, useRapier } from '@react-three/rapier';
import { type ComponentProps, useCallback, useEffect, useRef } from 'react';

import { segmentWindow } from '../core/course.ts';
import { controlStep, observeStep } from '../core/game.ts';
import { STEP_SECONDS } from '../core/loop.ts';
import { SLOPE_GRAVITY, startRide } from '../core/ride.ts';
import {
  applyCommand,
  type Course,
  createCourse,
  createRider,
  observe,
  type Rider,
} from '../physics/world.ts';
import { GameScene, type Stepper } from './GameScene.tsx';

type SceneProps = Omit<ComponentProps<typeof GameScene>, 'step'>;
type Props = SceneProps & { onReady: () => void };

const GRAVITY: [number, number, number] = [SLOPE_GRAVITY.x, SLOPE_GRAVITY.y, SLOPE_GRAVITY.z];

function PhysicsScene({ onReady, ...props }: Props) {
  const { world, rapier } = useRapier();
  const sim = useRef<{ course: Course; rider: Rider } | null>(null);

  useEffect(() => {
    world.timestep = STEP_SECONDS;
    const course = createCourse(rapier, world);
    const start = startRide().position;
    const rider = createRider(rapier, world, start);
    const { first, last } = segmentWindow(start.z);
    course.show(first, last);
    applyCommand(rider, { velocity: { x: 0, y: 0, z: 0 }, place: null, hold: true });
    world.step();
    sim.current = { course, rider };
    onReady();
    return () => {
      sim.current = null;
    };
  }, [world, rapier, onReady]);

  const step = useCallback<Stepper>(
    (game, frame, start) => {
      const current = sim.current;
      if (!current) return game;
      const { first, last } = segmentWindow(game.ride.position.z);
      current.course.show(first, last);
      const control = controlStep(game, frame, start, STEP_SECONDS);
      applyCommand(current.rider, control.command);
      world.step();
      const observed = observe(rapier, world, current.rider, current.course.obstacles);
      return observeStep(control.game, observed, STEP_SECONDS);
    },
    [world, rapier],
  );

  return <GameScene {...props} step={step} />;
}

export default function PhysicsGame(props: Props) {
  return (
    <Physics paused gravity={GRAVITY} timeStep={STEP_SECONDS}>
      <PhysicsScene {...props} />
    </Physics>
  );
}
