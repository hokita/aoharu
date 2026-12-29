import type { SnowFlow } from '../core/snow/flow';
import type { ScreenAction } from '../core/snow/screens';
import { playSfx, setHiss, stopSfx, unlockAudio } from './player';
import type { ToneSpec } from './sfx';
import { carveHiss, snowCues } from './snowSfx';

export interface AudioPort {
  unlock(): Promise<void>;
  play(tones: ToneSpec[]): void;
  setHiss(level: number): void;
  stop(): void;
}

export const PLAYER_PORT: AudioPort = {
  unlock: unlockAudio,
  play: playSfx,
  setHiss,
  stop: stopSfx,
};

export class SnowAudio {
  private ready: Promise<void> = Promise.resolve();
  private epoch = 0;

  constructor(private readonly port: AudioPort) {}

  action(action: ScreenAction): void {
    if (action === 'start' || action === 'resume') this.ready = this.port.unlock();
  }

  phaseChanged(before: SnowFlow, after: SnowFlow): void {
    if (after.phase !== 'riding') this.port.setHiss(0);
    if (after.phase === 'riding' && before.phase === 'result') this.cut();
    const cues = snowCues(before, after);
    if (cues.length === 0) return;
    const epoch = this.epoch;
    void this.ready.then(() => {
      if (epoch !== this.epoch) return;
      for (const cue of cues) this.port.play(cue);
    });
  }

  frame(state: SnowFlow): void {
    this.port.setHiss(carveHiss(state.phase === 'riding', state.ride.vx));
  }

  shutdown(): void {
    this.cut();
  }

  private cut(): void {
    this.epoch += 1;
    this.port.stop();
  }
}
