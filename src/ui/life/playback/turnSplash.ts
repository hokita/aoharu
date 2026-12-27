import { TYPE } from '../../typeScale';
import type { FxTime, FxTweens } from '../fxScene';
import {
  holdSplash,
  SPLASH_DEPTH,
  type SplashEnd,
  type SplashTarget,
  splashText,
  type TextScene,
} from '../splash';

export type ExamOutcome = { roll: number; required: number; passed: boolean };

const SPLASH_SIZE = TYPE.title;
const ANNOUNCE_SIZE = TYPE.title;
const STAGE_SIZE = TYPE.display;

export interface TurnSplashes {
  hold(text: string, resume: (halted: boolean) => void): void;
  play(text: string, done: () => void): void;
  announce(text: string, done: () => void): void;
  verdict(exam: ExamOutcome, done: () => void): void;
  stage(text: string, end: SplashEnd, fadeDelay: number): void;
}

interface SplashHost {
  readonly halted: boolean;
  finishTurn(): void;
}

export class TurnSplash implements TurnSplashes {
  constructor(
    private readonly scene: TextScene & { tweens: FxTweens; time: FxTime },
    private readonly host: SplashHost,
    private readonly examSplash: (exam: ExamOutcome) => SplashTarget,
  ) {}

  hold(text: string, resume: (halted: boolean) => void): void {
    const target = splashText(this.scene, text, { size: SPLASH_SIZE, depth: SPLASH_DEPTH });
    holdSplash(this.scene, target, () => this.host.halted, {
      cut: () => resume(true),
      faded: () => resume(this.host.halted),
    });
  }

  play(text: string, done: () => void): void {
    this.hold(text, (halted) => {
      if (!halted) this.host.finishTurn();
      done();
    });
  }

  announce(text: string, done: () => void): void {
    this.holdTurn(splashText(this.scene, text, { size: ANNOUNCE_SIZE, depth: SPLASH_DEPTH }), done);
  }

  verdict(exam: ExamOutcome, done: () => void): void {
    this.holdTurn(this.examSplash(exam), done);
  }

  stage(text: string, end: SplashEnd, fadeDelay: number): void {
    const target = splashText(this.scene, text, { size: STAGE_SIZE, depth: SPLASH_DEPTH });
    holdSplash(this.scene, target, () => this.host.halted, end, fadeDelay);
  }

  private holdTurn(target: SplashTarget, done: () => void): void {
    holdSplash(this.scene, target, () => this.host.halted, {
      cut: done,
      faded: () => {
        this.host.finishTurn();
        done();
      },
    });
  }
}
