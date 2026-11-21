import { describe, expect, it } from 'vitest';

import { STAGE_LENGTH } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  BODY_CENTER_DY,
  BODY_HALF_HEIGHT,
  BODY_HALF_WIDTH,
  HEAD_CENTER_DY,
  HEAD_RADIUS,
  PAWN_HEIGHT,
  PAWN_ORIGIN_Y,
  PAWN_WIDTH,
  TILE_SIZE,
  tileAngle,
  tileCenter,
  tokenCenter,
} from '../ui/lifeLayout';

const CHIP = TILE_SIZE - 10;
const SEATS = [0, 1, 2, 3] as const;

describe('tileCenter', () => {
  it('starts at the top left and ends lower down', () => {
    const first = tileCenter(0);
    const last = tileCenter(STAGE_LENGTH - 1);

    expect(last.y).toBeGreaterThan(first.y);
  });

  it('keeps every square on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const { x, y } = tileCenter(index);

      expect(x - CHIP / 2).toBeGreaterThanOrEqual(0);
      expect(x + CHIP / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - CHIP / 2).toBeGreaterThanOrEqual(0);
      expect(y + CHIP / 2).toBeLessThanOrEqual(HEIGHT);
    }
  });

  it('spaces every square evenly along the path', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const a = tileCenter(index);
      const b = tileCenter(index + 1);
      const gap = Math.hypot(b.x - a.x, b.y - a.y);

      expect(gap).toBeGreaterThan(TILE_SIZE - 6);
      expect(gap).toBeLessThan(TILE_SIZE + 2);
    }
  });

  it('never lets two squares touch', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const a = tileCenter(index);
      const b = tileCenter(index + 1);

      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(CHIP);
    }
  });
});

describe('tokenCenter', () => {
  it('gives all four players their own spot on every square', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const spots = SEATS.map((seat) => tokenCenter(index, seat));
      const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

      expect(distinct.size).toBe(4);
    }
  });

  function crossSquareMargin(a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return Math.max(dx - PAWN_WIDTH, dy - PAWN_HEIGHT);
  }

  it('keeps the worst-case cross-square clearance no worse than the offsets were tuned for', () => {
    const slots: { index: number; x: number; y: number }[] = [];
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of SEATS) slots.push({ index, ...tokenCenter(index, seat) });
    }

    let worst = Infinity;
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        if (slots[i].index === slots[j].index) continue;

        worst = Math.min(worst, crossSquareMargin(slots[i], slots[j]));
      }
    }

    expect(worst).toBeGreaterThan(-26);
  });

  it("keeps every seat's head visible from whichever other seat is drawn on top of it, on every square", () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const spots = SEATS.map((seat) => tokenCenter(index, seat));

      for (let back = 0; back < spots.length; back++) {
        for (let front = back + 1; front < spots.length; front++) {
          const dx = Math.abs(spots[back].x - spots[front].x);
          const dy = Math.abs(spots[back].y + HEAD_CENTER_DY - (spots[front].y + BODY_CENTER_DY));

          const headClear =
            dx >= HEAD_RADIUS + BODY_HALF_WIDTH || dy >= HEAD_RADIUS + BODY_HALF_HEIGHT;

          expect(headClear).toBe(true);
        }
      }
    }
  });

  it('keeps every token on the canvas, on every square, for every seat', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of SEATS) {
        const { x, y } = tokenCenter(index, seat);

        expect(x - PAWN_WIDTH / 2).toBeGreaterThanOrEqual(0);
        expect(x + PAWN_WIDTH / 2).toBeLessThanOrEqual(WIDTH);
        expect(y - PAWN_ORIGIN_Y * PAWN_HEIGHT).toBeGreaterThanOrEqual(0);
        expect(y + (1 - PAWN_ORIGIN_Y) * PAWN_HEIGHT).toBeLessThanOrEqual(HEIGHT);
      }
    }
  });

  it('moves with its square', () => {
    expect(tokenCenter(1, 0).x).not.toBe(tokenCenter(0, 0).x);
  });
});

describe('tileAngle', () => {
  it('lies flat along the first row', () => {
    expect(tileAngle(1)).toBeCloseTo(0, 1);
  });

  it('stays within a half turn either way', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      expect(Math.abs(tileAngle(index))).toBeLessThanOrEqual(Math.PI);
    }
  });
});
