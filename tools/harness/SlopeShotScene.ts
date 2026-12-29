import Phaser from 'phaser';
import { visibleChunks } from '../../src/core/snow/course';
import type { SnowFlow } from '../../src/core/snow/flow';
import { formatMetres } from '../../src/core/snow/metres';
import { type Ride, scoreOf } from '../../src/core/snow/ride';
import { screenFor } from '../../src/core/snow/screens';
import { trickReadout } from '../../src/core/snow/tricks';
import { createSlopeView, type SlopeView } from '../../src/snow3d/slopeView';
import type { RankingView } from '../../src/ui/gameRanking';
import { addDistanceHud, addTrickHud } from '../../src/ui/snowHud';
import { trickHudPainter } from '../../src/ui/snowHudLook';
import { buildSnowSheet } from '../../src/ui/snowSheets';
import type { SheetBoard } from './snowBoards';

export interface SlopeShot {
  ride: Ride;
  sheet?: SnowFlow;
  board?: SheetBoard;
  pixelRatio?: number;
}

const HELD_FRAME = { phase: 'riding', steer: 0, dtMs: 0, frameMs: 16, still: false } as const;
const SHEET_FRAME = { steer: 0, dtMs: 16, frameMs: 16, still: false } as const;
const SHOT_PIXEL_RATIO = 2;

export class SlopeShotScene extends Phaser.Scene {
  private ride: Ride | null = null;
  private view: SlopeView | null = null;
  private sheet: SnowFlow | null = null;
  private board: SheetBoard | null = null;
  private pixelRatio = SHOT_PIXEL_RATIO;

  constructor() {
    super('SlopeShot');
  }

  init(data: Partial<SlopeShot>): void {
    this.ride = data.ride ?? null;
    this.sheet = data.sheet ?? null;
    this.board = data.board ?? null;
    this.pixelRatio = data.pixelRatio ?? SHOT_PIXEL_RATIO;
  }

  create(): void {
    const host = this.game.canvas.parentElement;
    if (host === null || this.ride === null)
      throw new Error('the slope shot needs a ride and a host');
    this.view = createSlopeView(
      host,
      this.game.canvas,
      { onLost: () => undefined },
      this.pixelRatio,
      window.location.search,
    );
    const screen = this.sheet === null ? null : screenFor(this.sheet);
    if (screen === null) {
      addDistanceHud(this)
        .setVisible(true)
        .setText(formatMetres(scoreOf(this.ride)));
      trickHudPainter(addTrickHud(this))(trickReadout(this.ride));
    } else this.showBoard(buildSnowSheet(this, screen, () => undefined).board);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.view?.dispose();
      this.view = null;
    });
  }

  private showBoard(view: RankingView | null): void {
    if (view === null || this.board === null) return;
    if ('status' in this.board) view.status(this.board.status);
    else view.render(this.board.entries, this.board.highlight);
  }

  update(): void {
    if (this.ride === null) return;
    const frame = this.sheet === null ? HELD_FRAME : { ...SHEET_FRAME, phase: this.sheet.phase };
    this.view?.render({ ...frame, ride: this.ride }, visibleChunks(this.ride.seed, this.ride.z));
  }
}
