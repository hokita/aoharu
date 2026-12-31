import { describe, expect, it } from 'vitest';

import { GAMES, type GameEntry, gameGlyphs, visibleGames } from '../games';

function entry(title: string, unreleased = false): GameEntry {
  return {
    title,
    tagline: '',
    target: { scene: title },
    gameKey: title.toLowerCase(),
    accent: 0,
    icon: 'bird',
    unreleased,
  };
}

describe('visibleGames', () => {
  it('hides unreleased games from players', () => {
    const games = [entry('released'), entry('wip', true)];

    expect(visibleGames(games, false).map((g) => g.title)).toEqual(['released']);
  });

  it('shows them once the debug flag is on', () => {
    const games = [entry('released'), entry('wip', true)];

    expect(visibleGames(games, true).map((g) => g.title)).toEqual(['released', 'wip']);
  });

  it('keeps registry order either way', () => {
    const games = [entry('a', true), entry('b'), entry('c', true), entry('d')];

    expect(visibleGames(games, true).map((g) => g.title)).toEqual(['a', 'b', 'c', 'd']);
    expect(visibleGames(games, false).map((g) => g.title)).toEqual(['b', 'd']);
  });

  it('treats an entry with no flag as released', () => {
    const games: GameEntry[] = [
      {
        title: 'plain',
        tagline: '',
        target: { scene: 'P' },
        gameKey: 'p',
        accent: 0,
        icon: 'bird',
      },
    ];

    expect(visibleGames(games, false)).toHaveLength(1);
  });
});

describe('GAMES', () => {
  it('gives 人生ゲーム the die icon', () => {
    expect(GAMES.find((game) => game.gameKey === 'life')?.icon).toBe('die');
  });

  it('lists 青鳥, 人生ゲーム, スノーボード, its debug run and its character check, never the removed 白銀 scene even in debug', () => {
    expect(GAMES.map((game) => game.gameKey)).toEqual([
      'bird',
      'life',
      'snowboard',
      'snowboard-debug',
      'snowboard-viewer',
    ]);
    expect(visibleGames(GAMES, true).map((game) => game.target)).not.toContainEqual({
      scene: 'Snow',
    });
  });

  it('opens Powder Rin, the snowboard game page, not its model viewer', () => {
    expect(GAMES.find((game) => game.gameKey === 'snowboard')).toMatchObject({
      title: 'Powder Rin',
      target: { href: '/snowboard/' },
      icon: 'snowboard',
    });
  });

  it('opens the snowboard game with its stats overlay from スノボ（デバッグ）', () => {
    expect(GAMES.find((game) => game.gameKey === 'snowboard-debug')).toMatchObject({
      title: 'スノボ（デバッグ）',
      tagline: '性能表示つきで遊ぶ',
      target: { href: '/snowboard/?debug=stats' },
      icon: 'snowboard',
    });
  });

  it('opens the snowboard character viewer from キャラクター確認', () => {
    expect(GAMES.find((game) => game.gameKey === 'snowboard-viewer')).toMatchObject({
      title: 'キャラクター確認',
      tagline: 'スノーボードのライダーを見る',
      target: { href: '/snowboard/?debug=viewer' },
      icon: 'snowboard',
    });
  });

  it('shows キャラクター確認 only once the debug flag is on', () => {
    expect(visibleGames(GAMES, false).map((game) => game.gameKey)).not.toContain(
      'snowboard-viewer',
    );
    expect(visibleGames(GAMES, true).map((game) => game.gameKey)).toContain('snowboard-viewer');
  });

  it('shows スノボ（デバッグ） only once the debug flag is on', () => {
    expect(visibleGames(GAMES, false).map((game) => game.gameKey)).not.toContain('snowboard-debug');
    expect(visibleGames(GAMES, true).map((game) => game.gameKey)).toContain('snowboard-debug');
  });

  it('shows スノーボード only once the debug flag is on', () => {
    expect(visibleGames(GAMES, false).map((game) => game.gameKey)).not.toContain('snowboard');
    expect(visibleGames(GAMES, true).map((game) => game.gameKey)).toContain('snowboard');
  });
});

describe('gameGlyphs', () => {
  it('covers every title and tagline, so the font is ready before the menu draws', () => {
    const glyphs = gameGlyphs([entry('スノーボード'), { ...entry('青鳥'), tagline: 'ゲレンデ' }]);

    for (const char of 'スノーボード青鳥ゲレンデ') expect(glyphs).toContain(char);
  });
});
