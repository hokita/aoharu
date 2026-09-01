import { describe, expect, it } from 'vitest';

import { STAGE_LENGTH } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  COLUMNS,
  connectorAngle,
  connectorCenter,
  TILE_SIZE,
  TOKEN_RADIUS,
  tileCenter,
  tokenCenter,
} from '../ui/lifeLayout';

describe('tileCenter', () => {
  it('puts the first square in the top-left of the board', () => {
    const first = tileCenter(0);
    const second = tileCenter(1);

    expect(second.x).toBeGreaterThan(first.x);
    expect(second.y).toBe(first.y);
  });

  // The path snakes, so consecutive indices are always adjacent tiles: the
  // token steps down a row rather than flying back across the board.
  it('turns back on itself at the end of a row', () => {
    const lastOfRow = tileCenter(COLUMNS - 1);
    const firstOfNext = tileCenter(COLUMNS);

    expect(firstOfNext.x).toBe(lastOfRow.x);
    expect(firstOfNext.y).toBeGreaterThan(lastOfRow.y);
  });

  it('runs the second row right to left', () => {
    expect(tileCenter(COLUMNS + 1).x).toBeLessThan(tileCenter(COLUMNS).x);
  });

  it('centres the board horizontally', () => {
    const left = tileCenter(0).x - TILE_SIZE / 2;
    const right = tileCenter(COLUMNS - 1).x + TILE_SIZE / 2;

    expect(left).toBeCloseTo(WIDTH - right);
  });

  it('keeps every square on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const { x, y } = tileCenter(index);

      expect(x - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(x + TILE_SIZE / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(y + TILE_SIZE / 2).toBeLessThanOrEqual(HEIGHT);
    }
  });
});

describe('tokenCenter', () => {
  // A token at the tile centre covers the tier icon, which is the only thing
  // a tile says.
  it('parks the token off the tile centre', () => {
    const centre = tileCenter(5);
    const token = tokenCenter(5, 0);

    expect(token.x).not.toBe(centre.x);
    expect(token.y).not.toBe(centre.y);
  });

  it('gives all four players their own corner of a tile', () => {
    const spots = [0, 1, 2, 3].map((player) => tokenCenter(7, player));
    const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

    expect(distinct.size).toBe(4);
  });

  it('keeps every token inside its tile', () => {
    const centre = tileCenter(7);

    for (const player of [0, 1, 2, 3]) {
      const { x, y } = tokenCenter(7, player);

      expect(Math.abs(x - centre.x) + TOKEN_RADIUS).toBeLessThanOrEqual(TILE_SIZE / 2);
      expect(Math.abs(y - centre.y) + TOKEN_RADIUS).toBeLessThanOrEqual(TILE_SIZE / 2);
    }
  });

  // Four tokens sharing a tile must read as four, not as one blob.
  it('keeps two tokens on one tile from overlapping', () => {
    const spots = [0, 1, 2, 3].map((player) => tokenCenter(7, player));

    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) {
        const gap = Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);

        expect(gap).toBeGreaterThan(TOKEN_RADIUS * 2);
      }
    }
  });

  it('moves with its tile', () => {
    expect(tokenCenter(1, 0).x).not.toBe(tokenCenter(0, 0).x);
  });
});

describe('connectorCenter', () => {
  it('sits midway between the two tiles it joins', () => {
    const a = tileCenter(0);
    const b = tileCenter(1);
    const joint = connectorCenter(0);

    expect(joint.x).toBeCloseTo((a.x + b.x) / 2);
    expect(joint.y).toBeCloseTo((a.y + b.y) / 2);
  });

  it('has one joint per gap, all on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const { x, y } = connectorCenter(index);

      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(HEIGHT);
    }
  });
});

describe('connectorAngle', () => {
  it('points right along the first row', () => {
    expect(connectorAngle(0)).toBeCloseTo(0);
  });

  it('points down where the path turns a row', () => {
    expect(connectorAngle(COLUMNS - 1)).toBeCloseTo(Math.PI / 2);
  });

  it('points left along the second row', () => {
    expect(Math.abs(connectorAngle(COLUMNS))).toBeCloseTo(Math.PI);
  });
});
