import { describe, expect, it } from 'vitest';

import { BOARD, GOAL_INDEX, LIFE_GLYPHS, START_MONEY } from '../core/life/board';

describe('BOARD', () => {
  it('runs from スタート to ゴール', () => {
    expect(BOARD[0].label).toBe('スタート');
    expect(BOARD[GOAL_INDEX].label).toBe('ゴール');
  });

  it('is 24 squares', () => {
    expect(BOARD).toHaveLength(24);
    expect(GOAL_INDEX).toBe(23);
  });

  it('labels every square', () => {
    expect(BOARD.filter((square) => square.label.length === 0)).toEqual([]);
  });

  // Not a taste check — a board whose deltas sum negative would send most runs
  // below zero, where loadBest floors the best score at 0 and the result
  // screen stops meaning anything.
  it('pays out more than it charges', () => {
    const total = BOARD.reduce((sum, square) => sum + square.money, 0);

    expect(total).toBeGreaterThan(0);
  });

  it('starts the player with money in hand', () => {
    expect(START_MONEY).toBeGreaterThan(0);
  });
});

describe('LIFE_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it('covers every character of every board label', () => {
    const labels = BOARD.map((square) => square.label).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the digits and signs the board draws', () => {
    const missing = [...'0123456789+-'].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
