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

interface RankingHeader {
  heading: string;
  play: string;
}

export function rankingHeader(selected: GameEntry): RankingHeader {
  return { heading: `${selected.title} ${TOP}`, play: `${selected.title}であそぶ` };
}
