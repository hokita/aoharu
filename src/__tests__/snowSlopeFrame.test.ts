import { describe, expect, it } from 'vitest';

import { initialRide, type Ride } from '../core/snow/ride';
import {
  type SlopeFrame,
  type SlopeFrameInput,
  slopeFrameStart,
  stepSlopeFrame,
} from '../snow3d/slopeFrame';
import { chaseCamera } from '../snow3d/slopeLayout';

const carving: Ride = { ...initialRide(1), z: 60, vx: 7 };

function ride(frames: Partial<SlopeFrameInput>[], start = slopeFrameStart(2)) {
  let state = start;
  let last: SlopeFrame | null = null;
  for (const frame of frames) {
    last = stepSlopeFrame(state, {
      phase: 'riding',
      ride: carving,
      steer: 1,
      dtMs: 16,
      frameMs: 16,
      still: false,
      ...frame,
    });
    state = last.state;
  }
  if (last === null) throw new Error('no frames');
  return last;
}

const carveFor = (count: number, still: boolean) =>
  ride(Array.from({ length: count }, () => ({ still })));

describe('stepSlopeFrame', () => {
  it('passes the steering to the rider pose', () => {
    expect(ride([{ steer: -1 }]).clock.steer).toBe(-1);
    expect(ride([{ steer: 1 }]).clock.steer).toBe(1);
  });

  it('throws snow while she carves', () => {
    expect(carveFor(30, false).chips.length).toBeGreaterThan(0);
  });

  it('throws no snow with reduced motion', () => {
    expect(carveFor(30, true).chips).toEqual([]);
  });

  it('shakes the camera just after a crash', () => {
    const crashed = { ...carving, crashed: true };
    const before = carveFor(10, false);
    const shot = ride(
      [
        { phase: 'result', ride: crashed },
        { phase: 'result', ride: crashed },
      ],
      before.state,
    );
    const steady = ride([{ phase: 'result', ride: crashed, still: true }], before.state);
    expect(shot.view.position).not.toEqual(steady.view.position);
  });

  it('lowers the pixel ratio after a stretch of slow real frame intervals, whatever the smoothed delta says', () => {
    const smoothedOnly = ride(
      Array.from({ length: 130 }, () => ({ dtMs: 30, frameMs: 16 })),
      slopeFrameStart(2),
    );
    expect(smoothedOnly.pixelRatio).toBe(2);
    const slow = ride(
      Array.from({ length: 130 }, () => ({ dtMs: 16, frameMs: 30 })),
      slopeFrameStart(2),
    );
    expect(slow.pixelRatio).toBe(1.5);
  });

  it('holds the camera steady after a crash with reduced motion', () => {
    const crashed = { ...carving, crashed: true };
    const frame = ride([{ phase: 'result', ride: crashed, still: true }]);
    expect(frame.view).toEqual(chaseCamera(crashed));
  });
});

describe('slope frame quality with shadows', () => {
  it('reports the shadows-off step from the quality trial', () => {
    const shadowed = slopeFrameStart(2, { shadows: true });
    expect(shadowed.quality.canDropShadows).toBe(true);
    expect(slopeFrameStart(2).quality.canDropShadows).toBe(false);
    const frame = stepSlopeFrame(shadowed, {
      phase: 'riding',
      ride: initialRide(1),
      dtMs: 16,
      frameMs: 16,
      still: false,
      steer: 0,
    });
    expect(frame.shadowsOff).toBe(false);
  });
});
