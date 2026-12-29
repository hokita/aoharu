import { type GameEntry, visibleGames } from '../games';
import { boardOf, type GameBoard } from './gameBoards';

const TOP = 'トップ5';

export interface RankedGame extends GameEntry {
  board: GameBoard;
}

export function rankedGames(games: GameEntry[], debug: boolean): RankedGame[] {
  return visibleGames(games, debug).flatMap((game) => {
    const board = boardOf(game.gameKey);
    return board === null ? [] : [{ ...game, board }];
  });
}

export function openingGame(ranked: RankedGame[], lastPlayed: string | null): RankedGame {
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
