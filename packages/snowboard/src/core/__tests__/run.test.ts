import { describe, expect, it } from 'vitest';

import {
  clipFor,
  FALL_PENALTY_SECONDS,
  FALLEN_SECONDS,
  isMoving,
  isTouchdown,
  LANDED_SECONDS,
  startRun,
  stepRun,
  WOBBLE_SECONDS,
} from '../run.ts';

const STEP = 1 / 60;

function after(run: ReturnType<typeof startRun>, seconds: number) {
  let next = run;
  for (let t = 0; t < seconds - 1e-9; t += STEP) next = stepRun(next, null, STEP);
  return next;
}

describe('stepRun', () => {
  it('waits at the gate without counting time until the start', () => {
    const waiting = after(startRun(), 2);
    expect(waiting.phase).toBe('ready');
    expect(waiting.time).toBe(0);
    const riding = stepRun(waiting, 'start', STEP);
    expect(riding.phase).toBe('riding');
  });

  it('goes up, comes down and rides on after a clean landing', () => {
    const riding = stepRun(startRun(), 'start', STEP);
    const air = stepRun(riding, 'takeoff', STEP);
    expect(air.phase).toBe('air');
    const landed = stepRun(air, 'clean-landing', STEP);
    expect(landed.phase).toBe('landed');
    expect(after(landed, LANDED_SECONDS).phase).toBe('riding');
  });

  it('falls on a crash, gets up after a pause and pays a time penalty', () => {
    const riding = stepRun(startRun(), 'start', STEP);
    const fallen = stepRun(riding, 'crash', STEP);
    expect(fallen.phase).toBe('fallen');
    expect(after(fallen, FALLEN_SECONDS / 2).phase).toBe('fallen');
    const up = after(fallen, FALLEN_SECONDS);
    expect(up.phase).toBe('riding');
    expect(up.time).toBeCloseTo(fallen.time + FALLEN_SECONDS + FALL_PENALTY_SECONDS, 1);
  });

  it('snaps onto a rail from the air, grinds, and leaves it into the air or a fall', () => {
    const air = stepRun(stepRun(startRun(), 'start', STEP), 'takeoff', STEP);
    const grinding = stepRun(air, 'snap', STEP);
    expect(grinding.phase).toBe('grind');
    expect(isMoving(grinding)).toBe(true);
    expect(stepRun(grinding, 'takeoff', STEP).phase).toBe('air');
    expect(stepRun(grinding, 'crash', STEP).phase).toBe('fallen');
    expect(stepRun(stepRun(startRun(), 'start', STEP), 'snap', STEP).phase).toBe('riding');
  });

  it('stops the clock at the finish', () => {
    const riding = after(stepRun(startRun(), 'start', STEP), 1);
    const finished = after(stepRun(riding, 'finish', STEP), 3);
    expect(finished.phase).toBe('finished');
    expect(finished.time).toBeCloseTo(riding.time + STEP, 5);
  });

  it('ignores events that make no sense in the current phase', () => {
    expect(stepRun(startRun(), 'takeoff', STEP).phase).toBe('ready');
    const air = stepRun(stepRun(startRun(), 'start', STEP), 'takeoff', STEP);
    expect(stepRun(air, 'takeoff', STEP).phase).toBe('air');
  });
});

describe('clipFor', () => {
  it('picks the clip from the phase; riding carves blend inside the stance family', () => {
    const riding = stepRun(startRun(), 'start', STEP);
    expect(clipFor(riding)).toBe('stance');
    expect(clipFor(stepRun(riding, 'takeoff', STEP))).toBe('jump');
    expect(clipFor(stepRun(riding, 'crash', STEP))).toBe('fall');
    expect(clipFor(stepRun(stepRun(riding, 'takeoff', STEP), 'snap', STEP))).toBe('grind');
  });

  it('stands her in the ready pose until the start', () => {
    expect(clipFor(startRun())).toBe('ready');
  });
});

describe('a sketchy landing', () => {
  const inAir = () => stepRun(stepRun(startRun(), 'start', 0), 'takeoff', 0);

  it('wobbles, then rides on with no time penalty', () => {
    const wobbling = stepRun(inAir(), 'sketchy-landing', 0);
    expect(wobbling.phase).toBe('wobble');
    expect(isMoving(wobbling)).toBe(true);
    expect(isTouchdown(wobbling.phase)).toBe(true);
    const after = stepRun(wobbling, null, WOBBLE_SECONDS);
    expect(after.phase).toBe('riding');
    expect(after.time).toBeCloseTo(WOBBLE_SECONDS, 5);
  });

  it('can jump again or crash while wobbling', () => {
    const wobbling = stepRun(inAir(), 'sketchy-landing', 0);
    expect(stepRun(wobbling, 'takeoff', 0).phase).toBe('air');
    expect(stepRun(wobbling, 'crash', 0).phase).toBe('fallen');
  });

  it('shows the wobble clip', () => {
    expect(clipFor(stepRun(inAir(), 'sketchy-landing', 0))).toBe('wobble');
  });

  it('counts a clean landing as a touchdown too, but not riding', () => {
    expect(isTouchdown('landed')).toBe(true);
    expect(isTouchdown('riding')).toBe(false);
  });
});
