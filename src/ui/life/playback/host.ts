import type { LifeEvent, LifeState, Stats, TurnLog } from '@aoharu/life-core';
import type { ToneSpec } from '../../../audio/sfx';
import type { SpinMode } from '../../lifeDice';
import type { ThrowHooks } from '../die';
import type { FxCue } from '../fxPlan';
import type { Walker } from '../walk';

interface Shown {
  readonly panel: { readonly visible: boolean };
}

interface PlaybackBoard {
  readonly stage: number;
  readonly tokens: Walker[];
  readonly ring: { setRotation(angle: number): unknown };
  paint(stage: number): void;
}

export interface PlaybackHost {
  readonly halted: boolean;
  state: LifeState | null;
  readonly board: PlaybackBoard;
  readonly header: { showStage(title: string): void };
  readonly event: {
    showStats(stats: Stats, event: LifeEvent | null): void;
  };
  readonly fx: {
    play(cues: FxCue[], square: number): void;
    cover(stage: number): { lift(): void };
  };
  reducedMotion(): boolean;
  readonly hand: Shown;
  readonly status: Shown;
  myPlayerIndex(): number | null;
  cue(tones: ToneSpec[]): void;
  finishTurn(): void;
  renderAll(state: LifeState): void;
  renderStage(state: LifeState): void;
  syncTokens(state: LifeState): void;
  showYouRing(square: number | null): void;
  setSpinMode(mode: SpinMode): void;
  throwDie(roll: number, hooks: ThrowHooks): void;
  setEventActive(active: boolean): void;
  setHandActive(active: boolean): void;
  setStatusActive(active: boolean): void;
  setJobActive(active: boolean): void;
  setExamActive(active: boolean): void;
  renderEventContent(log: TurnLog, state: LifeState): void;
  renderEventPanel(log: TurnLog): void;
}
