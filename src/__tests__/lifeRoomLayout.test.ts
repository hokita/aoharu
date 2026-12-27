import { SEAT_COUNT } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  RESET_HEIGHT,
  RESET_Y,
  SEAT_GAP,
  SEAT_HEIGHT,
  SEAT_TOP,
  START_HEIGHT,
  START_Y,
  STATUS_Y,
} from '../ui/life/roomLayout';
import { TYPE } from '../ui/typeScale';

const STATUS_HALF_LINE = TYPE.body;
const lastSeatBottom = SEAT_TOP + (SEAT_COUNT - 1) * (SEAT_HEIGHT + SEAT_GAP) + SEAT_HEIGHT / 2;
const startTop = START_Y - START_HEIGHT / 2;

describe('room screen layout', () => {
  it('puts the status line below the last seat', () => {
    expect(STATUS_Y - STATUS_HALF_LINE).toBeGreaterThan(lastSeatBottom);
  });

  it('keeps the status line clear of スタート', () => {
    expect(STATUS_Y + STATUS_HALF_LINE).toBeLessThan(startTop);
  });

  it('keeps スタート clear of リセット', () => {
    expect(START_Y + START_HEIGHT / 2).toBeLessThan(RESET_Y - RESET_HEIGHT / 2);
  });
});
