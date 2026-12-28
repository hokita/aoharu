import { SEAT_COUNT } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { HEIGHT } from '../gameConfig';
import {
  COUNT_Y,
  HEADING_Y,
  RESET_Y,
  SEAT_HEIGHT,
  SEAT_TOP,
  START_Y,
  STATUS_Y,
} from '../ui/life/roomLayout';
import { BUTTON_HEIGHT } from '../ui/sheet/controls';
import { TYPE } from '../ui/typeScale';

const lastSeatBottom = SEAT_TOP + SEAT_COUNT * SEAT_HEIGHT;

describe('room sheet layout', () => {
  it('puts the count line under the heading and above the seats', () => {
    expect(COUNT_Y).toBeGreaterThan(HEADING_Y + TYPE.title);
    expect(COUNT_Y + TYPE.caption).toBeLessThan(SEAT_TOP);
  });

  it('puts the status line below the last seat and clear of スタート', () => {
    expect(STATUS_Y - TYPE.body).toBeGreaterThan(lastSeatBottom);
    expect(STATUS_Y + TYPE.body).toBeLessThan(START_Y);
  });

  it('keeps スタート clear of the reset link, and the reset link clear of the bottom edge', () => {
    expect(START_Y + BUTTON_HEIGHT).toBeLessThan(RESET_Y);
    expect(RESET_Y + BUTTON_HEIGHT).toBeLessThanOrEqual(HEIGHT - 24);
  });
});
