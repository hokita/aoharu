import { WIDTH } from '../../gameConfig';
import { initialRide, type Ride, type Steer, scoreOf, stepRide } from './ride';

export type SnowPhase =
  | 'loading'
  | 'failed'
  | 'unsupported'
  | 'title'
  | 'riding'
  | 'paused'
  | 'result';

export interface SnowFlow {
  phase: SnowPhase;
  ride: Ride;
  best: number | null;
  score: number;
  newBest: boolean;
}

export type SnowEvent =
  | { type: 'loaded' }
  | { type: 'loadFailed' }
  | { type: 'unsupported' }
  | { type: 'start'; seed: number }
  | { type: 'tick'; steer: Steer; dtMs: number }
  | { type: 'hidden' }
  | { type: 'resume' }
  | { type: 'lost' };

export function initialFlow(best: number | null): SnowFlow {
  return { phase: 'loading', ride: initialRide(0), best, score: 0, newBest: false };
}

function finish(state: SnowFlow, ride: Ride): SnowFlow {
  const score = scoreOf(ride);
  const newBest = state.best === null || score > state.best;
  const best = newBest ? score : state.best;
  return { ...state, phase: 'result', ride, score, best, newBest };
}

function tick(state: SnowFlow, steer: Steer, dtMs: number): SnowFlow {
  const ride = stepRide(state.ride, steer, dtMs);
  return ride.crashed ? finish(state, ride) : { ...state, ride };
}

function whenIn(state: SnowFlow, phases: SnowPhase[], next: () => SnowFlow): SnowFlow {
  return phases.includes(state.phase) ? next() : state;
}

export function flow(state: SnowFlow, event: SnowEvent): SnowFlow {
  switch (event.type) {
    case 'loaded':
      return whenIn(state, ['loading'], () => ({ ...state, phase: 'title' }));
    case 'loadFailed':
      return whenIn(state, ['loading'], () => ({ ...state, phase: 'failed' }));
    case 'unsupported':
      return whenIn(state, ['loading'], () => ({ ...state, phase: 'unsupported' }));
    case 'start':
      return whenIn(state, ['title', 'result'], () => ({
        ...state,
        phase: 'riding',
        ride: initialRide(event.seed),
      }));
    case 'tick':
      return whenIn(state, ['riding'], () => tick(state, event.steer, event.dtMs));
    case 'hidden':
      return whenIn(state, ['riding'], () => ({ ...state, phase: 'paused' }));
    case 'resume':
      return whenIn(state, ['paused'], () => ({ ...state, phase: 'riding' }));
    case 'lost':
      return { ...state, phase: 'failed' };
  }
}

export function steerFrom(
  pointers: readonly { x: number }[],
  keys: { left: boolean; right: boolean },
): Steer {
  const left = keys.left || pointers.some((p) => p.x < WIDTH / 2);
  const right = keys.right || pointers.some((p) => p.x >= WIDTH / 2);
  if (left === right) return 0;
  return left ? -1 : 1;
}
