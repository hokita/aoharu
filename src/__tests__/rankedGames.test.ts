import { describe, expect, it } from 'vitest';
import { GAME_BOARDS } from '../core/gameBoards';
import { openingGame, rankedGames, rankingHeader } from '../core/rankedGames';
import { GAMES } from '../games';

const released = rankedGames(GAMES, false);
const all = rankedGames(GAMES, true);

describe('rankedGames', () => {
  it('lists 青鳥 alone, with or without debug, and never a game without a board', () => {
    expect(released.map((game) => game.gameKey)).toEqual(['bird']);
    expect(all.map((game) => game.gameKey)).toEqual(['bird']);
  });

  it('carries the game’s board, so a ranked game always has its score format', () => {
    expect(all.map((game) => game.board)).toEqual([GAME_BOARDS.bird]);
  });
});

describe('openingGame', () => {
  it('opens on 青鳥 by default', () => {
    expect(openingGame(all, null).gameKey).toBe('bird');
  });

  it('falls back to 青鳥 when the game played last has no board, as a stored 白銀 does', () => {
    expect(openingGame(all, 'snow').gameKey).toBe('bird');
    expect(openingGame(all, 'life').gameKey).toBe('bird');
  });
});

describe('rankingHeader', () => {
  it('heads the board 青鳥 トップ5 and labels the button 青鳥であそぶ', () => {
    expect(rankingHeader(released[0])).toEqual({
      heading: '青鳥 トップ5',
      play: '青鳥であそぶ',
    });
  });
});
