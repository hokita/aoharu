export interface GameBoard {
  gameKey: string;
  maxScore: number;
}

export const GAME_BOARDS = {
  bird: { gameKey: 'bird', maxScore: 999 },
  snow: { gameKey: 'snow', maxScore: 99_999 },
} as const satisfies Record<string, GameBoard>;
