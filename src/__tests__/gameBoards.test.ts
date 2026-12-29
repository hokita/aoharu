import { describe, expect, it } from 'vitest';
import { GAME_BOARDS } from '../core/gameBoards';

describe('GAME_BOARDS', () => {
  it('keys every board by the game it stores scores under', () => {
    expect(Object.entries(GAME_BOARDS).map(([key, board]) => [key, board.gameKey])).toEqual([
      ['bird', 'bird'],
      ['snow', 'snow'],
    ]);
  });

  it('caps bird at 999 and snow at 99,999', () => {
    expect([GAME_BOARDS.bird.maxScore, GAME_BOARDS.snow.maxScore]).toEqual([999, 99_999]);
  });
});
