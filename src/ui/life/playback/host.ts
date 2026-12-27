import type { ToneSpec } from '../../../audio/sfx';
import type { LifeEvent, Tier } from '../../../core/life/board';
import type { LifeState, TurnLog } from '../../../core/life/state';
import type { Stats } from '../../../core/life/stats';
import type { SpinMode } from '../../lifeDice';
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
    burst(tier: Tier | null): void;
  };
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
  throwDie(roll: number, done: () => void): void;
  setEventActive(active: boolean): void;
  setHandActive(active: boolean): void;
  setStatusActive(active: boolean): void;
  setJobActive(active: boolean): void;
  setExamActive(active: boolean): void;
  renderEventContent(log: TurnLog, state: LifeState): void;
  renderEventPanel(log: TurnLog): void;
}
