import Phaser from 'phaser';
import { chunkAt, chunkIndexAt } from '../../src/core/snow/course';
import { initialRide, type Ride } from '../../src/core/snow/ride';
import type { SlopeView } from '../../src/snow3d/slopeView';

const SAMPLE_RIDE: Ride = { ...initialRide(7), t: 70, z: 180, x: 0.8, vx: 4, v: 18.4 };
const CHUNKS_AHEAD = 6;
const SAMPLE_CHUNKS = Array.from({ length: CHUNKS_AHEAD + 2 }, (_, i) =>
  chunkAt(SAMPLE_RIDE.seed, chunkIndexAt(SAMPLE_RIDE.z) - 1 + i),
);

export class SlopeScene extends Phaser.Scene {
  private view: SlopeView | null = null;

  constructor() {
    super('Slope');
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.view?.dispose());
    const host = this.game.canvas.parentElement;
    if (host === null) throw new Error('the game canvas has no parent element');
    void import('../../src/snow3d/slopeView').then(({ createSlopeView }) => {
      this.view = createSlopeView(host, this.game.canvas, { onLost: () => {} });
    });
  }

  update(): void {
    this.view?.render(SAMPLE_RIDE, SAMPLE_CHUNKS);
  }
}
