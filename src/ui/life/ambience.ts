import { ambientPlan } from './fxPlan';

interface AmbientEmitter {
  readonly emitting: boolean;
  start(): unknown;
  stop(): unknown;
  setParticleTint(tint: number): unknown;
}

export class Ambience {
  constructor(
    private readonly emitter: AmbientEmitter,
    private readonly reducedMotion: () => boolean,
  ) {}

  show(stage: number): void {
    const cue = ambientPlan(stage, this.reducedMotion());
    if (cue === null) {
      if (this.emitter.emitting) this.emitter.stop();
      return;
    }
    this.emitter.setParticleTint(cue.tint);
    if (!this.emitter.emitting) this.emitter.start();
  }
}
