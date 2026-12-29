export interface GameBoard {
  gameKey: string;
  maxScore: number;
  format(score: number): string;
}

export const GAME_BOARDS = {
  bird: { gameKey: 'bird', maxScore: 999, format: String },
} as const satisfies Record<string, GameBoard>;

export function boardOf(gameKey: string): GameBoard | null {
  return Object.values(GAME_BOARDS).find((board) => board.gameKey === gameKey) ?? null;
}
