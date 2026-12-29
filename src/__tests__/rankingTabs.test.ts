import { describe, expect, it } from 'vitest';
import { GAME_BOARDS } from '../core/gameBoards';
import { openingGame, rankedGames, rankingHeader } from '../core/rankingTabs';
import { GAMES } from '../games';

const released = rankedGames(GAMES, false);
const all = rankedGames(GAMES, true);

describe('rankedGames', () => {
  it('lists only 青鳥 until 白銀 is released', () => {
    expect(released.map((game) => game.gameKey)).toEqual(['bird']);
  });

  it('lists 青鳥 and 白銀 with debug, and never a game without a board', () => {
    expect(all.map((game) => game.gameKey)).toEqual(['bird', 'snow']);
    expect(all.every((game) => game.gameKey in GAME_BOARDS)).toBe(true);
  });

  it('carries each game’s board, so a ranked game always has its score format', () => {
    expect(all.map((game) => game.board)).toEqual([GAME_BOARDS.bird, GAME_BOARDS.snow]);
  });
});

describe('openingGame', () => {
  it('opens on 青鳥 by default', () => {
    expect(openingGame(all, null).gameKey).toBe('bird');
  });

  it('opens on the game played last', () => {
    expect(openingGame(all, 'snow').gameKey).toBe('snow');
  });

  it('falls back to 青鳥 when the game played last is not visible or has no board', () => {
    expect(openingGame(released, 'snow').gameKey).toBe('bird');
    expect(openingGame(all, 'life').gameKey).toBe('bird');
  });
});

describe('rankingHeader', () => {
  it('shows no tabs with one visible game and keeps the heading 青鳥 トップ5', () => {
    expect(rankingHeader(released, released[0])).toEqual({
      heading: '青鳥 トップ5',
      tabs: [],
      caption: null,
      play: '青鳥であそぶ',
    });
  });

  it('shows 青鳥 and 白銀 as tabs with a トップ5 caption, 青鳥 selected', () => {
    expect(rankingHeader(all, all[0])).toEqual({
      heading: null,
      tabs: [
        { gameKey: 'bird', title: '青鳥', selected: true },
        { gameKey: 'snow', title: '白銀', selected: false },
      ],
      caption: 'トップ5',
      play: '青鳥であそぶ',
    });
  });

  it('selects 白銀 and relabels the button 白銀であそぶ', () => {
    const header = rankingHeader(all, all[1]);

    expect(header.tabs.map((tab) => tab.selected)).toEqual([false, true]);
    expect(header.play).toBe('白銀であそぶ');
  });
});
