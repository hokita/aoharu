import { describe, expect, it } from 'vitest';

import {
  easeGaze,
  GAZE_EASE_SECONDS,
  gazeTarget,
  HEAD_TURN_LIMIT,
  MAX_SPIN_LEAD,
  NECK_SHARE,
  SPIN_LEAD_SECONDS,
  SPINE_TWIST_LIMIT,
  spinLead,
  splitTurn,
  spottedRiding,
  turnsUpperBody,
} from '../gaze.ts';
import { headTurn } from '../riderPose.ts';

const DEGREES = Math.PI / 180;

describe('spinLead', () => {
  it('looks nowhere extra when she is not spinning', () => {
    expect(spinLead(0)).toBeCloseTo(0, 10);
  });

  it('leads the rotation by where the spin will be a moment later', () => {
    expect(spinLead(90 * DEGREES)).toBeCloseTo(90 * DEGREES * SPIN_LEAD_SECONDS, 6);
    expect(spinLead(-90 * DEGREES)).toBeCloseTo(-90 * DEGREES * SPIN_LEAD_SECONDS, 6);
  });

  it('caps the lead for fast spins', () => {
    expect(spinLead(540 * DEGREES)).toBeCloseTo(MAX_SPIN_LEAD, 6);
    expect(spinLead(-540 * DEGREES)).toBeCloseTo(-MAX_SPIN_LEAD, 6);
    expect(MAX_SPIN_LEAD).toBeCloseTo(60 * DEGREES, 6);
  });
});

describe('gazeTarget', () => {
  it('adds the spin lead to the carve and stance turn', () => {
    const rate = 200 * DEGREES;
    expect(gazeTarget(0.3, 'switch', rate)).toBeCloseTo(
      headTurn(0.3, 'switch') + spinLead(rate),
      6,
    );
  });
});

describe('easeGaze', () => {
  it('moves most of the way to the target within its ease time', () => {
    const eased = easeGaze(0, 1, GAZE_EASE_SECONDS);
    expect(eased).toBeCloseTo(1 - Math.exp(-1), 6);
  });

  it('turns a sudden stance flip into a turn over several frames', () => {
    const frame = 1 / 60;
    const first = easeGaze(0, -150 * DEGREES, frame);
    expect(Math.abs(first)).toBeLessThan(25 * DEGREES);
  });
});

describe('splitTurn', () => {
  const BAKED = 50 * DEGREES;

  it('turns the neck and head 40/60 while the face stays within the limit of the chest', () => {
    const turn = splitTurn(-30 * DEGREES, BAKED);
    expect(turn.neck).toBeCloseTo(-30 * DEGREES * NECK_SHARE, 6);
    expect(turn.head).toBeCloseTo(-30 * DEGREES * (1 - NECK_SHARE), 6);
    expect(turn.spine).toBeCloseTo(0, 10);
  });

  it('twists the shoulders for the part that would push the face past the limit', () => {
    const turn = splitTurn(20 * DEGREES, 40 * DEGREES);
    expect(turn.neck + turn.head).toBeCloseTo(HEAD_TURN_LIMIT - 40 * DEGREES, 6);
    expect(turn.spine).toBeCloseTo(10 * DEGREES, 6);
  });

  it('caps the shoulder twist and drops what is left', () => {
    const turn = splitTurn(-150 * DEGREES, BAKED);
    expect(BAKED + turn.neck + turn.head).toBeCloseTo(-HEAD_TURN_LIMIT, 6);
    expect(turn.spine).toBeCloseTo(-SPINE_TWIST_LIMIT, 6);
    expect(HEAD_TURN_LIMIT).toBeCloseTo(50 * DEGREES, 6);
    expect(SPINE_TWIST_LIMIT).toBeCloseTo(45 * DEGREES, 6);
  });

  it('brings back a face the clip already turned past the limit', () => {
    const turn = splitTurn(0, 60 * DEGREES);
    expect(turn.neck + turn.head).toBeCloseTo(HEAD_TURN_LIMIT - 60 * DEGREES, 6);
    expect(turn.spine).toBeCloseTo(10 * DEGREES, 6);
  });
});

describe('spottedRiding', () => {
  it('is the riding stance while she is not spinning', () => {
    expect(spottedRiding(80 * DEGREES, 0)).toBe('regular');
    expect(spottedRiding(100 * DEGREES, 0)).toBe('switch');
  });

  it('switches shoulders before the body reaches the half turn, ahead of the spin', () => {
    expect(spottedRiding(70 * DEGREES, 300 * DEGREES)).toBe('switch');
    expect(spottedRiding(-70 * DEGREES, -300 * DEGREES)).toBe('switch');
    expect(spottedRiding(70 * DEGREES, -300 * DEGREES)).toBe('regular');
  });
});

describe('gaze while grabbing', () => {
  it('turns the upper body back to the clip pose while a grab is held', () => {
    expect(gazeTarget(1, 'regular', 9, true)).toBe(0);
    expect(gazeTarget(1, 'regular', 9, false)).toBe(gazeTarget(1, 'regular', 9));
  });

  it('stops turning the upper body once the gaze has settled during a grab', () => {
    expect(turnsUpperBody(20 * DEGREES, true)).toBe(true);
    expect(turnsUpperBody(0.5 * DEGREES, true)).toBe(false);
    expect(turnsUpperBody(0, false)).toBe(true);
  });
});
