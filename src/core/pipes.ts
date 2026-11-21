import { WIDTH } from '../gameConfig';
import type { Rect } from './collision';
import {
  GAP_MAX_CENTER,
  GAP_MIN_CENTER,
  PIPE_GAP,
  PIPE_SPACING_MAX,
  PIPE_SPACING_MIN,
  PIPE_SPEED,
  PIPE_WIDTH,
  PLAY_BOTTOM,
} from './tuning';

export interface Pipe {
  x: number;
  gapCenterY: number;
  scored: boolean;
}

export interface PipesState {
  pipes: Pipe[];
  distanceSinceSpawn: number;
  nextSpacing: number;
}

const FIRST_SPACING = (PIPE_SPACING_MIN + PIPE_SPACING_MAX) / 2;

export function createPipes(): PipesState {
  return { pipes: [], distanceSinceSpawn: 0, nextSpacing: FIRST_SPACING };
}

function drawSpacing(random: () => number): number {
  return PIPE_SPACING_MIN + random() * (PIPE_SPACING_MAX - PIPE_SPACING_MIN);
}

export function step(state: PipesState, dtMs: number, random: () => number): PipesState {
  const dx = PIPE_SPEED * (dtMs / 1000);
  const pipes = state.pipes.map((p) => ({ ...p, x: p.x - dx })).filter((p) => p.x + PIPE_WIDTH > 0);

  let distance = state.distanceSinceSpawn + dx;
  let nextSpacing = state.nextSpacing;
  while (distance >= nextSpacing) {
    distance -= nextSpacing;
    pipes.push({
      x: WIDTH - distance,
      gapCenterY: GAP_MIN_CENTER + random() * (GAP_MAX_CENTER - GAP_MIN_CENTER),
      scored: false,
    });
    nextSpacing = drawSpacing(random);
  }
  return { pipes, distanceSinceSpawn: distance, nextSpacing };
}

export function rectsOf(pipe: Pipe): [Rect, Rect] {
  const gapTop = pipe.gapCenterY - PIPE_GAP / 2;
  const gapBottom = pipe.gapCenterY + PIPE_GAP / 2;
  return [
    { x: pipe.x, y: 0, width: PIPE_WIDTH, height: gapTop },
    { x: pipe.x, y: gapBottom, width: PIPE_WIDTH, height: PLAY_BOTTOM - gapBottom },
  ];
}

export function passedPipe(
  state: PipesState,
  birdX: number,
): { state: PipesState; passed: number } {
  let passed = 0;
  const pipes = state.pipes.map((p) => {
    if (!p.scored && p.x + PIPE_WIDTH < birdX) {
      passed += 1;
      return { ...p, scored: true };
    }
    return p;
  });
  return {
    state: { pipes, distanceSinceSpawn: state.distanceSinceSpawn, nextSpacing: state.nextSpacing },
    passed,
  };
}
