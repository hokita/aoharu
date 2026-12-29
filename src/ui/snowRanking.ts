import { GAME_BOARDS } from '../core/gameBoards';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { type GameRanking, gameRanking, type RankingView } from './gameRanking';

type Later = (ms: number, run: () => void) => void;

export class SnowRanking {
  private shown: RankingView | null = null;
  private readonly ranking: GameRanking;

  constructor(
    private readonly later: Later,
    private readonly active: () => boolean,
  ) {
    const showing: RankingView = {
      render: (entries, highlight) => this.shown?.render(entries, highlight),
      status: (text) => this.shown?.status(text),
    };
    this.ranking = gameRanking(GAME_BOARDS.snow, showing);
  }

  rideStarted(): void {
    this.ranking.runs.next();
  }

  resultShown(view: RankingView, score: number): void {
    this.shown = view;
    const current = () => this.active() && this.shown === view;
    this.later(RESULT_AFTER_CRASH_MS, () => {
      if (current()) void this.ranking.flow.run(score, current);
    });
  }

  sheetClosed(): void {
    this.shown = null;
  }
}
