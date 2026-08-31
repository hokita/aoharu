// Geometry for the game board. Pure on purpose, like menuLayout: the scene
// has to place 24 tiles on a path that reverses every row, and that
// arithmetic is worth testing without a Phaser canvas in the room.

import { WIDTH } from '../gameConfig';

export const COLUMNS = 4;
export const TILE_SIZE = 88;
const TILE_GAP = 10;
/** Top of the first row, leaving the 所持金 readout its own band above. */
const BOARD_TOP = 170;

const BOARD_WIDTH = COLUMNS * TILE_SIZE + (COLUMNS - 1) * TILE_GAP;
const BOARD_LEFT = (WIDTH - BOARD_WIDTH) / 2;

/**
 * Centre of the nth square.
 *
 * The path snakes: row 0 runs left to right, row 1 right to left, and so on,
 * so consecutive indices are always adjacent tiles and the token never has to
 * fly back across the board at a row break.
 */
export function tileCenter(index: number): { x: number; y: number } {
  const row = Math.floor(index / COLUMNS);
  const inRow = index % COLUMNS;
  const column = row % 2 === 0 ? inRow : COLUMNS - 1 - inRow;

  return {
    x: BOARD_LEFT + column * (TILE_SIZE + TILE_GAP) + TILE_SIZE / 2,
    y: BOARD_TOP + row * (TILE_SIZE + TILE_GAP) + TILE_SIZE / 2,
  };
}

export const TOKEN_RADIUS = 15;
/** Distance from the tile edge to a token's centre. */
const TOKEN_INSET = 16;

/**
 * Where player `player`'s token sits on tile `index`.
 *
 * One corner each rather than the tile centre, for two reasons: a token in
 * the middle covers the tier icon, which is the only thing a tile says; and
 * four players sharing a square have to read as four tokens, not one blob.
 */
export function tokenCenter(index: number, player: number): { x: number; y: number } {
  const { x, y } = tileCenter(index);
  const left = player % 2 === 0;
  const top = player < 2;

  return {
    x: left ? x - TILE_SIZE / 2 + TOKEN_INSET : x + TILE_SIZE / 2 - TOKEN_INSET,
    y: top ? y - TILE_SIZE / 2 + TOKEN_INSET : y + TILE_SIZE / 2 - TOKEN_INSET,
  };
}

/**
 * Midpoint of the gap between square `index` and `index + 1`, where the
 * path ribbon's direction arrow sits. The snake guarantees the two tiles
 * are adjacent, so the midpoint always lands inside the gap between them.
 */
export function connectorCenter(index: number): { x: number; y: number } {
  const a = tileCenter(index);
  const b = tileCenter(index + 1);

  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Which way the path runs through that gap, as a rotation for the arrow. */
export function connectorAngle(index: number): number {
  const a = tileCenter(index);
  const b = tileCenter(index + 1);

  return Math.atan2(b.y - a.y, b.x - a.x);
}
