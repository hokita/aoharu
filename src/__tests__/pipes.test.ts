import { describe, expect, it } from 'vitest';

import { createPipes, passedPipe, rectsOf, step } from '../core/pipes';
import {
  GAP_MAX_CENTER,
  GAP_MIN_CENTER,
  PIPE_GAP,
  PIPE_SPACING_MAX,
  PIPE_SPACING_MIN,
  PIPE_SPEED,
  PIPE_WIDTH,
  PLAY_BOTTOM,
} from '../core/tuning';
import { WIDTH } from '../gameConfig';

/** The first pipe's spawn distance — createPipes seeds it to the midpoint. */
const SPAWN_SEED = (PIPE_SPACING_MIN + PIPE_SPACING_MAX) / 2;

/** ms of scrolling needed to cover the given distance in px. */
const msFor = (px: number) => (px / PIPE_SPEED) * 1000;

describe('pipes', () => {
  it('starts empty', () => {
    expect(createPipes()).toEqual({ pipes: [], distanceSinceSpawn: 0, nextSpacing: SPAWN_SEED });
  });

  it('spawns a pipe at the right edge after PIPE_SPACING px of scroll', () => {
    const s = step(createPipes(), msFor(SPAWN_SEED), () => 0.5);
    expect(s.pipes).toHaveLength(1);
    expect(s.pipes[0].x).toBeCloseTo(WIDTH);
    expect(s.pipes[0].scored).toBe(false);
  });

  it('does not spawn before PIPE_SPACING px', () => {
    const s = step(createPipes(), msFor(SPAWN_SEED / 2), () => 0.5);
    expect(s.pipes).toHaveLength(0);
  });

  it('scrolls existing pipes left', () => {
    const one = step(createPipes(), msFor(SPAWN_SEED), () => 0.5);
    const later = step(one, msFor(50), () => 0.5);
    expect(later.pipes[0].x).toBeCloseTo(WIDTH - 50);
  });

  it('clamps the gap center away from ceiling and ground', () => {
    const low = step(createPipes(), msFor(SPAWN_SEED), () => 0);
    const high = step(createPipes(), msFor(SPAWN_SEED), () => 1);
    expect(low.pipes[0].gapCenterY).toBeCloseTo(GAP_MIN_CENTER);
    expect(high.pipes[0].gapCenterY).toBeCloseTo(GAP_MAX_CENTER);
  });

  it('culls pipes fully past the left edge', () => {
    let s = step(createPipes(), msFor(SPAWN_SEED), () => 0.5);
    s = step(s, msFor(WIDTH + PIPE_WIDTH + 1), () => 0.5);
    expect(s.pipes.every((p) => p.x + PIPE_WIDTH > 0)).toBe(true);
  });

  it('does not mutate the input state', () => {
    const before = createPipes();
    step(before, msFor(SPAWN_SEED), () => 0.5);
    expect(before).toEqual({ pipes: [], distanceSinceSpawn: 0, nextSpacing: SPAWN_SEED });
  });

  it('derives both shaft rects from the gap', () => {
    const pipe = { x: 200, gapCenterY: 400, scored: false };
    const [top, bottom] = rectsOf(pipe);
    expect(top).toEqual({ x: 200, y: 0, width: PIPE_WIDTH, height: 400 - PIPE_GAP / 2 });
    expect(bottom.x).toBe(200);
    expect(bottom.y).toBe(400 + PIPE_GAP / 2);
    expect(bottom.height).toBeCloseTo(PLAY_BOTTOM - (400 + PIPE_GAP / 2));
  });

  it('scores a pipe exactly once when its trailing edge passes the bird', () => {
    const behind = { x: 100 - PIPE_WIDTH - 1, gapCenterY: 400, scored: false };
    const ahead = { x: 300, gapCenterY: 400, scored: false };
    const s = { pipes: [behind, ahead], distanceSinceSpawn: 0, nextSpacing: SPAWN_SEED };

    const first = passedPipe(s, 100);
    expect(first.passed).toBe(1);
    const second = passedPipe(first.state, 100);
    expect(second.passed).toBe(0);
  });
});

describe('pipes spawn-boundary overshoot', () => {
  it('positions a pipe by how far past the spawn boundary the frame scrolled', () => {
    const s = step(createPipes(), msFor(SPAWN_SEED + 30), () => 0.5);
    expect(s.pipes).toHaveLength(1);
    expect(s.pipes[0].x).toBeCloseTo(WIDTH - 30);
  });

  it('keeps PIPE_SPACING between pipes when one frame crosses two boundaries', () => {
    const s = step(createPipes(), msFor(SPAWN_SEED * 2 + 50), () => 0.5);
    expect(s.pipes).toHaveLength(2);
    expect(s.pipes[0].x).toBeCloseTo(WIDTH - (SPAWN_SEED + 50));
    expect(s.pipes[1].x).toBeCloseTo(WIDTH - 50);
  });
});

describe('random pipe spacing', () => {
  it('seeds the first gap at the midpoint of the range', () => {
    expect(createPipes().nextSpacing).toBeCloseTo((PIPE_SPACING_MIN + PIPE_SPACING_MAX) / 2);
  });

  it('draws the next spacing from the range via the injected random', () => {
    // random() = 0 → the minimum; = 1 → the maximum.
    const low = step(createPipes(), msFor(SPAWN_SEED), () => 0);
    const high = step(createPipes(), msFor(SPAWN_SEED), () => 1);
    expect(low.nextSpacing).toBeCloseTo(PIPE_SPACING_MIN);
    expect(high.nextSpacing).toBeCloseTo(PIPE_SPACING_MAX);
  });

  it('keeps every drawn spacing inside the range', () => {
    let s = createPipes();
    let rolls = 0;
    const random = () => {
      rolls += 1;
      return (rolls * 0.37) % 1;
    };
    for (let i = 0; i < 30; i++) {
      s = step(s, msFor(400), random);
      expect(s.nextSpacing).toBeGreaterThanOrEqual(PIPE_SPACING_MIN);
      expect(s.nextSpacing).toBeLessThanOrEqual(PIPE_SPACING_MAX);
    }
  });

  it('separates consecutive pipes by the spacing that was pending for each', () => {
    // First pipe spawns after SPAWN_SEED; random() = 0 makes the next gap
    // PIPE_SPACING_MIN, so scrolling exactly that far spawns the second.
    const first = step(createPipes(), msFor(SPAWN_SEED), () => 0);
    const second = step(first, msFor(PIPE_SPACING_MIN), () => 0);
    expect(second.pipes).toHaveLength(2);
    // pipes[0] is the older pipe and sits further left, so the newer one leads it.
    expect(second.pipes[1].x - second.pipes[0].x).toBeCloseTo(PIPE_SPACING_MIN);
  });
});
