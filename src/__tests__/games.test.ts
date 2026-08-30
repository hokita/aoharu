import { describe, expect, it } from 'vitest';

import { type GameEntry, visibleGames } from '../games';

function entry(title: string, unreleased = false): GameEntry {
  return {
    title,
    tagline: '',
    sceneKey: title,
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

  // The menu stacks cards in registry order, so filtering must not reshuffle.
  it('keeps registry order either way', () => {
    const games = [entry('a', true), entry('b'), entry('c', true), entry('d')];

    expect(visibleGames(games, true).map((g) => g.title)).toEqual(['a', 'b', 'c', 'd']);
    expect(visibleGames(games, false).map((g) => g.title)).toEqual(['b', 'd']);
  });

  it('treats an entry with no flag as released', () => {
    const games: GameEntry[] = [
      { title: 'plain', tagline: '', sceneKey: 'P', gameKey: 'p', accent: 0, icon: 'bird' },
    ];

    expect(visibleGames(games, false)).toHaveLength(1);
  });
});
