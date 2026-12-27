import { describe, expect, it } from 'vitest';

import { GOAL_INDEX } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import { DIE_SHADOW_DROP, DIE_SIZE, DIE_X, DIE_Y } from '../ui/life/die';
import { CARD_HEIGHT, CARD_Y, SPIN_BUTTON_Y, TURN_BUTTON_HEIGHT } from '../ui/life/layout';
import { tileCenter } from '../ui/lifeLayout';
import { CHIP_PAD, CHIP_SIZE } from '../ui/lifeTextures';

describe('turn button / stat card layout (FIX E)', () => {
  it('reserves at least as much clearance below the turn buttons’ padded texture as the pre-task-10 layout did (46px)', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThanOrEqual(46);
  });

  it('is not the shipped-then-reverted 869/4px regression', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThan(4);
  });

  it('keeps at least 16px between the stat card and the turn buttons', () => {
    const cardBottom = CARD_Y + CARD_HEIGHT / 2;
    const buttonTop = SPIN_BUTTON_Y - TURN_BUTTON_HEIGHT / 2;
    expect(buttonTop - cardBottom).toBeGreaterThanOrEqual(16);
  });

  it('throws the die clear of the stat card rather than behind it', () => {
    const dieBottom = DIE_Y + DIE_SHADOW_DROP;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;

    expect(dieBottom).toBeLessThan(cardTop);
  });

  it('throws the die over the board', () => {
    const boardTop = tileCenter(0).y;
    const boardBottom = tileCenter(GOAL_INDEX).y;

    expect(DIE_Y).toBeGreaterThan(boardTop);
    expect(DIE_Y).toBeLessThan(boardBottom);
    expect(Math.abs(DIE_X - WIDTH / 2)).toBeLessThan(DIE_SIZE / 2);
  });

  it('does not let the stat card overlap the board’s own goal cap', () => {
    const goalCapHalf = (CHIP_SIZE + 14) / 2;
    const goalCapBottom = tileCenter(GOAL_INDEX).y + goalCapHalf;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;
    expect(cardTop).toBeGreaterThanOrEqual(goalCapBottom);
  });
});
