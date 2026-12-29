import { describe, expect, it } from 'vitest';

import { initialRide, type Ride } from '../core/snow/ride';
import { BOARD_LENGTH, PLANTED_BOARD, shoulderOf, waistSideOf } from '../core/snow/riderBones';
import {
  approachPose,
  BLEND_MS,
  blendPose,
  POSES,
  type PoseTarget,
  RESULT_AFTER_CRASH_MS,
  riderPose,
} from '../core/snow/riderPose';
import { add, length, scale, sub, type Vec3 } from '../core/snow/vec';

const riding = (ride: Partial<Ride>, steerIdleMs = 0) =>
  riderPose({ phase: 'riding', ride: { ...initialRide(1), ...ride }, steerIdleMs, crashMs: 0 });
const crashed = (crashMs: number) =>
  riderPose({
    phase: 'result',
    ride: { ...initialRide(1), crashed: true },
    steerIdleMs: 0,
    crashMs,
  });
const near = (a: Vec3 | null, b: Vec3) => (a === null ? Infinity : length(sub(a, b)));

describe('riderPose while riding', () => {
  it('leans onto the toe edge carving right and the heel edge carving left', () => {
    expect(riding({ vx: 7 }).roll).toBeCloseTo(-0.38);
    expect(riding({ vx: -7 }).roll).toBeCloseTo(0.36);
    expect(riding({ vx: 0 }).roll).toBe(0);
  });

  it('leans in proportion to the sideways speed', () => {
    expect(riding({ vx: 3.5 }).roll).toBeCloseTo(-0.19);
  });

  it('tucks after 600 ms without steering at 18 m/s or more', () => {
    expect(riding({ v: 18 }, 600).pelvisY).toBe(0.58);
    expect(riding({ v: 17 }, 600).pelvisY).not.toBe(0.58);
    expect(riding({ v: 18 }, 599).pelvisY).not.toBe(0.58);
  });

  it('rides with the goggles down and the board under the feet', () => {
    expect(riding({ vx: 2 })).toMatchObject({ gogglesUp: false, boardPlanted: false });
  });
});

describe('riderPose after a crash', () => {
  it('starts the tumble at the moment of the crash', () => {
    expect(crashed(0)).toEqual(POSES.crashStart);
  });

  it('settles into the crash pose after 600 ms', () => {
    expect(crashed(600)).toEqual(POSES.crash);
    expect(crashed(RESULT_AFTER_CRASH_MS - 1)).toEqual(POSES.crash);
  });

  it('tumbles between the two before 600 ms', () => {
    const mid = crashed(300);
    expect(mid.roll).toBeCloseTo((POSES.crashStart.roll + POSES.crash.roll) / 2);
  });

  it('keeps the goggles down while crashed', () => {
    expect(crashed(0).gogglesUp).toBe(false);
    expect(crashed(600).gogglesUp).toBe(false);
  });

  it('stands up into the result pose once the crash has played', () => {
    expect(crashed(RESULT_AFTER_CRASH_MS)).toEqual(POSES.result);
  });
});

describe('riderPose on the title and result', () => {
  const title = riderPose({ phase: 'title', ride: initialRide(1), steerIdleMs: 0, crashMs: 0 });

  it('pushes the goggles up on the title and the result', () => {
    expect(title.gogglesUp).toBe(true);
    expect(POSES.result.gogglesUp).toBe(true);
  });

  it('waves with the near hand above the shoulder on the title', () => {
    const hand = title.hands.right;
    expect(hand).not.toBeNull();
    expect(hand?.[1] ?? 0).toBeGreaterThan(shoulderOf(title, 'R')[1]);
  });

  it('plants the board upright on the result', () => {
    expect(POSES.result.boardPlanted).toBe(true);
  });

  it('puts one hand on the hip and the other on the planted board top edge', () => {
    const { result } = POSES;
    const top = add(PLANTED_BOARD.centre, scale(PLANTED_BOARD.axis, BOARD_LENGTH / 2));
    expect(near(result.hands.right, waistSideOf(result, 'R'))).toBeLessThan(0.05);
    expect(near(result.hands.left, top)).toBeLessThan(0.05);
  });
});

describe('blendPose', () => {
  const a = POSES.ride;
  const b = POSES.tuck;

  it('returns the first pose at 0 and the second at 1', () => {
    expect(blendPose(a, b, 0)).toEqual(a);
    expect(blendPose(a, b, 1)).toEqual(b);
  });

  it('interpolates numbers and joints halfway', () => {
    const mid = blendPose(a, b, 0.5);
    expect(mid.pelvisY).toBeCloseTo((a.pelvisY + b.pelvisY) / 2);
    expect(mid.joints.spine[2]).toBeCloseTo((a.joints.spine[2] + b.joints.spine[2]) / 2);
  });
});

describe('approachPose', () => {
  const from: PoseTarget = POSES.title;
  const to: PoseTarget = POSES.ride;
  const gapAfter = (ms: number, fps: number) => {
    const frames = Math.round((ms * fps) / 1000);
    let pose = from;
    for (let i = 0; i < frames; i++) pose = approachPose(pose, to, ms / frames);
    return (pose.pelvisY - to.pelvisY) / (from.pelvisY - to.pelvisY);
  };

  it('closes the same share of the gap at 60 and 30 fps', () => {
    expect(gapAfter(BLEND_MS, 60)).toBeCloseTo(gapAfter(BLEND_MS, 30), 6);
  });

  it('leaves about a third of the gap after one blend time', () => {
    expect(gapAfter(BLEND_MS, 60)).toBeCloseTo(Math.exp(-1), 6);
  });

  it('settles within 1% after five blend times', () => {
    expect(gapAfter(5 * BLEND_MS, 60)).toBeLessThan(0.01);
  });

  it('switches the goggles, board and hand targets at once', () => {
    const next = approachPose(from, to, 1000 / 60);
    expect(next).toMatchObject({ gogglesUp: false, boardPlanted: false, hands: to.hands });
  });
});
