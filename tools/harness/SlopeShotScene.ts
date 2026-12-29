import Phaser from 'phaser';
import { visibleChunks } from '../../src/core/snow/course';
import type { SnowFlow } from '../../src/core/snow/flow';
import { formatMetres } from '../../src/core/snow/metres';
import { type Ride, scoreOf } from '../../src/core/snow/ride';
import { screenFor } from '../../src/core/snow/screens';
import { trickReadout } from '../../src/core/snow/tricks';
import { createSlopeView, type SlopeView } from '../../src/snow3d/slopeView';
import { addDistanceHud, addTrickHud } from '../../src/ui/snowHud';
import { trickHudPainter } from '../../src/ui/snowHudLook';
import { buildSnowSheet } from '../../src/ui/snowSheets';

export interface SlopeShot {
  ride: Ride;
  sheet?: SnowFlow;
}

const HELD_FRAME = { phase: 'riding', steer: 0, dtMs: 0, frameMs: 16, still: false } as const;
const SHEET_FRAME = { phase: 'result', steer: 0, dtMs: 16, frameMs: 16, still: false } as const;

export class SlopeShotScene extends Phaser.Scene {
  private ride: Ride | null = null;
  private view: SlopeView | null = null;
  private sheet: SnowFlow | null = null;

  constructor() {
    super('SlopeShot');
  }

  init(data: Partial<SlopeShot>): void {
    this.ride = data.ride ?? null;
    this.sheet = data.sheet ?? null;
  }

  create(): void {
    const host = this.game.canvas.parentElement;
    if (host === null || this.ride === null)
      throw new Error('the slope shot needs a ride and a host');
    this.view = createSlopeView(
      host,
      this.game.canvas,
      { onLost: () => undefined },
      2,
      window.location.search,
    );
    const screen = this.sheet === null ? null : screenFor(this.sheet);
    if (screen === null) {
      addDistanceHud(this)
        .setVisible(true)
        .setText(formatMetres(scoreOf(this.ride)));
      trickHudPainter(addTrickHud(this))(trickReadout(this.ride));
    } else buildSnowSheet(this, screen, () => undefined);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.view?.dispose();
      this.view = null;
    });
  }

  update(): void {
    if (this.ride === null) return;
    const frame = this.sheet === null ? HELD_FRAME : SHEET_FRAME;
    this.view?.render({ ...frame, ride: this.ride }, visibleChunks(this.ride.seed, this.ride.z));
  }
}
