import type { SnowFlow } from '../core/snow/flow';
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
  unlock: () => {
    unlockAudio();
    return Promise.resolve();
  },
  play: playSfx,
  setHiss,
  stop: stopSfx,
};

export class SnowAudio {
  constructor(private readonly port: AudioPort) {}

  gesture(): void {
    void this.port.unlock();
  }

  phaseChanged(before: SnowFlow, after: SnowFlow): void {
    if (after.phase !== 'riding') this.port.setHiss(0);
    for (const cue of snowCues(before, after)) this.port.play(cue);
  }

  frame(state: SnowFlow): void {
    this.port.setHiss(carveHiss(state.phase === 'riding', state.ride.vx));
  }

  shutdown(): void {
    this.port.stop();
  }
}
