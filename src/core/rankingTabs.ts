import { type GameEntry, visibleGames } from '../games';
import { boardOf } from './gameBoards';

const TOP = 'トップ5';

export function rankedGames(games: GameEntry[], debug: boolean): GameEntry[] {
  return visibleGames(games, debug).filter((game) => boardOf(game.gameKey) !== null);
}

export function openingGame(ranked: GameEntry[], lastPlayed: string | null): GameEntry {
  return ranked.find((game) => game.gameKey === lastPlayed) ?? ranked[0];
}

interface RankingTab {
  gameKey: string;
  title: string;
  selected: boolean;
}

export interface RankingHeader {
  heading: string | null;
  tabs: RankingTab[];
  caption: string | null;
  play: string;
}

export function rankingHeader(ranked: GameEntry[], selected: GameEntry): RankingHeader {
  const play = `${selected.title}であそぶ`;
  if (ranked.length === 1) {
    return { heading: `${selected.title} ${TOP}`, tabs: [], caption: null, play };
  }
  const tabs = ranked.map(({ gameKey, title }) => ({
    gameKey,
    title,
    selected: gameKey === selected.gameKey,
  }));
  return { heading: null, tabs, caption: TOP, play };
}
