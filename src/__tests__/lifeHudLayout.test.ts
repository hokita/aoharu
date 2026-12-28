import { GOAL_INDEX, STAT_KEYS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import { DIE_SHADOW_DROP, DIE_SIZE, DIE_X, DIE_Y } from '../ui/life/die';
import { STRESS_BAR_WIDTH, statSpot } from '../ui/life/hud/statCard';
import {
  BUTTON_ROW_Y,
  CARDS_BUTTON_WIDTH,
  CARDS_BUTTON_X,
  HUD_BUTTON_HEIGHT,
  HUD_SHEET_TOP,
  PAUSE_BUTTON_HEIGHT,
  PAUSE_BUTTON_WIDTH,
  PAUSE_BUTTON_X,
  PAUSE_BUTTON_Y,
  REST_BUTTON_WIDTH,
  REST_BUTTON_X,
  SPIN_BUTTON_WIDTH,
  SPIN_BUTTON_X,
  STAT_COLUMN_WIDTH,
  STATUS_AREA_BOTTOM,
  STATUS_LINK_Y,
  TOP_BAR_HEIGHT,
  TURN_TEXT_WIDTH,
  TURN_TEXT_X,
} from '../ui/life/layout';
import { PAWN_HEIGHT, tileCenter } from '../ui/lifeLayout';
import { CHIP_PAD, CHIP_SIZE } from '../ui/lifeTextures';
import { SHEET_INSET } from '../ui/sheet/layout';

const LEFT = SHEET_INSET;
const RIGHT = WIDTH - SHEET_INSET;
const BUTTON_GAP = 8;

describe('the top turn bar', () => {
  it('ends above the pawns standing on the start tile', () => {
    expect(TOP_BAR_HEIGHT).toBeLessThanOrEqual(tileCenter(0).y - PAWN_HEIGHT);
  });

  it('holds the pause button at its right edge', () => {
    expect(PAUSE_BUTTON_X + PAUSE_BUTTON_WIDTH / 2).toBe(RIGHT);
    expect(PAUSE_BUTTON_Y - PAUSE_BUTTON_HEIGHT / 2).toBeGreaterThanOrEqual(0);
    expect(PAUSE_BUTTON_Y + PAUSE_BUTTON_HEIGHT / 2).toBeLessThanOrEqual(TOP_BAR_HEIGHT);
  });

  it('keeps the turn line clear of the pause button', () => {
    expect(TURN_TEXT_X + TURN_TEXT_WIDTH).toBeLessThan(PAUSE_BUTTON_X - PAUSE_BUTTON_WIDTH / 2);
  });
});

describe('the bottom stat sheet', () => {
  it('starts below the board’s goal cap', () => {
    const goalCapBottom = tileCenter(GOAL_INDEX).y + (CHIP_SIZE + 14) / 2;

    expect(HUD_SHEET_TOP).toBeGreaterThanOrEqual(goalCapBottom);
  });

  it('lets the die land over the board, clear of the sheet', () => {
    expect(DIE_Y + DIE_SHADOW_DROP).toBeLessThan(HUD_SHEET_TOP);
    expect(DIE_Y).toBeGreaterThan(tileCenter(0).y);
    expect(DIE_Y).toBeLessThan(tileCenter(GOAL_INDEX).y);
    expect(Math.abs(DIE_X - WIDTH / 2)).toBeLessThan(DIE_SIZE / 2);
  });

  it('lays the six stats out in three columns inside the sheet, above the status link', () => {
    const spots = STAT_KEYS.map(statSpot);
    const columns = new Set(spots.map((spot) => spot.x));

    expect(columns.size).toBe(3);
    expect(3 * STAT_COLUMN_WIDTH).toBe(RIGHT - LEFT);
    for (const spot of spots) {
      expect(spot.x - STAT_COLUMN_WIDTH / 2).toBeGreaterThanOrEqual(LEFT);
      expect(spot.x + STAT_COLUMN_WIDTH / 2).toBeLessThanOrEqual(RIGHT);
      expect(spot.y).toBeGreaterThan(HUD_SHEET_TOP);
      expect(spot.y).toBeLessThan(STATUS_LINK_Y);
    }
  });

  it('fits the stress bar inside the stress column', () => {
    expect(STRESS_BAR_WIDTH).toBeLessThan(STAT_COLUMN_WIDTH / 2);
  });

  it('puts the dice, cards and rest buttons in one row inside the sheet, below the status area', () => {
    const buttons = [
      { x: SPIN_BUTTON_X, width: SPIN_BUTTON_WIDTH },
      { x: CARDS_BUTTON_X, width: CARDS_BUTTON_WIDTH },
      { x: REST_BUTTON_X, width: REST_BUTTON_WIDTH },
    ].map(({ x, width }) => ({ left: x - width / 2, right: x + width / 2 }));

    expect(buttons[0].left).toBe(LEFT);
    expect(buttons[2].right).toBe(RIGHT);
    expect(buttons[1].left - buttons[0].right).toBeGreaterThanOrEqual(BUTTON_GAP);
    expect(buttons[2].left - buttons[1].right).toBeGreaterThanOrEqual(BUTTON_GAP);
    expect(BUTTON_ROW_Y - HUD_BUTTON_HEIGHT / 2).toBeGreaterThanOrEqual(STATUS_AREA_BOTTOM);
    expect(STATUS_LINK_Y).toBeLessThan(STATUS_AREA_BOTTOM);
  });

  it('keeps the 46px clearance below the buttons’ padded texture', () => {
    const paddedBottom = BUTTON_ROW_Y + HUD_BUTTON_HEIGHT / 2 + CHIP_PAD;

    expect(HEIGHT - paddedBottom).toBeGreaterThanOrEqual(46);
  });
});
