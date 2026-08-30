// Geometry for the game board. Pure on purpose, like menuLayout: the scene
// has to place 24 tiles on a path that reverses every row, and that
// arithmetic is worth testing without a Phaser canvas in the room.

import { WIDTH } from '../gameConfig';

export const COLUMNS = 4;
export const TILE_SIZE = 88;
export const TILE_GAP = 10;
/** Top of the first row, leaving the 所持金 readout its own band above. */
export const BOARD_TOP = 170;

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
