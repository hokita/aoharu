import { type Entry, glyphsOf, type Submission, submissionFor } from '@aoharu/life-core';
import type { GameBoard } from '../core/gameBoards';
import { saveLastPlayed } from '../core/lastGame';
import { loadPlayerName, savePlayerName } from '../core/playerName';
import { type RunTicket, runTicket } from '../core/runTicket';
import { fetchTop, type StartedRun, startRunOnline, submitScoreOnline } from '../firebase';
import { ensureGlyphs } from './fontReady';
import { type NamePromptOptions, type PromptLook, promptName } from './nameInput';

const NAME_LABEL = 'なまえを入力';

export interface RankingView {
  render(entries: Entry[], highlight?: { name: string; score: number }): void;
  status(text: string): void;
}

interface Runs {
  current(): Promise<StartedRun>;
}

type Ready = [Entry[], StartedRun];

function promptFor(submission: Submission, stored: string, look: PromptLook): NamePromptOptions {
  return submission === 'name'
    ? { label: NAME_LABEL, value: stored, ...look }
    : { value: stored, ...look };
}

function fetchBoard(gameKey: string): Promise<Entry[]> {
  const board = fetchTop(gameKey);
  board.catch(() => {});
  return board;
}

export class RankingFlow {
  private board: Promise<Entry[]>;

  constructor(
    private readonly game: GameBoard,
    private readonly view: RankingView,
    private readonly runs: Runs,
    private readonly look: PromptLook = {},
  ) {
    this.board = fetchBoard(game.gameKey);
  }

  async run(score: number, current: () => boolean): Promise<void> {
    const ready = await this.open(current);
    if (ready === null) return;

    const [entries, started] = ready;
    this.view.render(entries);
    const stored = loadPlayerName();
    const submission = submissionFor(entries, started.uid, score, stored, this.game.maxScore);
    if (submission === 'skip') return;

    const name =
      submission === 'silent' ? stored : await promptName(promptFor(submission, stored, this.look));
    if (name === null || !current()) return;

    savePlayerName(name);
    await this.submit(score, name, started.runId, submission, current);
  }

  private async open(current: () => boolean): Promise<Ready | null> {
    const pending = this.board;
    let ready: Ready;
    try {
      ready = await Promise.all([pending, this.runs.current()]);
    } catch {
      if (current()) this.view.status('ランキングを取得できませんでした');
      if (this.board === pending) this.board = fetchBoard(this.game.gameKey);
      return null;
    }
    if (!current()) return null;

    await ensureGlyphs(glyphsOf(ready[0]));
    return current() ? ready : null;
  }

  private async submit(
    score: number,
    name: string,
    runId: string,
    submission: Submission,
    current: () => boolean,
  ): Promise<void> {
    try {
      const result = await submitScoreOnline(this.game.gameKey, score, name, runId);
      if (!current()) return;
      this.board = Promise.resolve(result.entries);
      await ensureGlyphs(glyphsOf(result.entries));
      if (!current()) return;
      this.view.render(result.entries, result.qualified ? { name, score } : undefined);
    } catch {
      if (submission !== 'silent' && current()) this.view.status('とうろくに失敗しました');
    }
  }
}

export interface GameRanking {
  runs: RunTicket<StartedRun>;
  flow: RankingFlow;
}

export function gameRanking(
  game: GameBoard,
  view: RankingView,
  look: PromptLook = {},
): GameRanking {
  saveLastPlayed(game.gameKey);
  const runs = runTicket(() => startRunOnline(game.gameKey));
  return { runs, flow: new RankingFlow(game, view, runs, look) };
}
