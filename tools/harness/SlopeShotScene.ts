import Phaser from 'phaser';
import { visibleChunks } from '../../src/core/snow/course';
import { formatMetres } from '../../src/core/snow/metres';
import { type Ride, scoreOf } from '../../src/core/snow/ride';
import { createSlopeView, type SlopeView } from '../../src/snow3d/slopeView';
import { addDistanceHud } from '../../src/ui/snowHud';

export interface SlopeShot {
  ride: Ride;
}

const HELD_FRAME = { phase: 'riding', steer: 0, dtMs: 0, frameMs: 16, still: false } as const;

export class SlopeShotScene extends Phaser.Scene {
  private ride: Ride | null = null;
  private view: SlopeView | null = null;

  constructor() {
    super('SlopeShot');
  }

  init(data: Partial<SlopeShot>): void {
    this.ride = data.ride ?? null;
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
    addDistanceHud(this)
      .setVisible(true)
      .setText(formatMetres(scoreOf(this.ride)));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.view?.dispose();
      this.view = null;
    });
  }

  update(): void {
    if (this.ride === null) return;
    this.view?.render(
      { ...HELD_FRAME, ride: this.ride },
      visibleChunks(this.ride.seed, this.ride.z),
    );
  }
}
