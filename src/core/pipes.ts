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
import { WIDTH } from '../gameConfig';

export interface Pipe {
  x: number;
  gapCenterY: number;
  scored: boolean;
}

export interface PipesState {
  pipes: Pipe[];
  distanceSinceSpawn: number;
  /** Distance the field must scroll before the next pipe spawns. */
  nextSpacing: number;
}

/** Spacing for the very first pipe: createPipes takes no `random`, and the
 *  state must stay a plain value, so the range's midpoint stands in. */
const FIRST_SPACING = (PIPE_SPACING_MIN + PIPE_SPACING_MAX) / 2;

export function createPipes(): PipesState {
  return { pipes: [], distanceSinceSpawn: 0, nextSpacing: FIRST_SPACING };
}

function drawSpacing(random: () => number): number {
  return PIPE_SPACING_MIN + random() * (PIPE_SPACING_MAX - PIPE_SPACING_MIN);
}

/** Scroll left, spawn every PIPE_SPACING px, cull off-screen. `random` is injected for determinism. */
export function step(state: PipesState, dtMs: number, random: () => number): PipesState {
  const dx = PIPE_SPEED * (dtMs / 1000);
  const pipes = state.pipes
    .map((p) => ({ ...p, x: p.x - dx }))
    .filter((p) => p.x + PIPE_WIDTH > 0);

  let distance = state.distanceSinceSpawn + dx;
  let nextSpacing = state.nextSpacing;
  while (distance >= nextSpacing) {
    distance -= nextSpacing;
    // After the decrement, `distance` is how far the field has scrolled past
    // this pipe's spawn boundary — place it that far in from the right edge,
    // so spacing survives frames that overshoot or cross several boundaries.
    pipes.push({
      x: WIDTH - distance,
      gapCenterY: GAP_MIN_CENTER + random() * (GAP_MAX_CENTER - GAP_MIN_CENTER),
      scored: false,
    });
    // Each spawn decides how far the field travels before the next one.
    nextSpacing = drawSpacing(random);
  }
  return { pipes, distanceSinceSpawn: distance, nextSpacing };
}

/** The pipe's two solid shafts — the single geometry used by both collision and drawing. */
export function rectsOf(pipe: Pipe): [Rect, Rect] {
  const gapTop = pipe.gapCenterY - PIPE_GAP / 2;
  const gapBottom = pipe.gapCenterY + PIPE_GAP / 2;
  return [
    { x: pipe.x, y: 0, width: PIPE_WIDTH, height: gapTop },
    { x: pipe.x, y: gapBottom, width: PIPE_WIDTH, height: PLAY_BOTTOM - gapBottom },
  ];
}

/** Marks pipes whose trailing edge is behind the bird as scored; each scores once. */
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
