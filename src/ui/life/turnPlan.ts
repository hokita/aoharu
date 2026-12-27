import { type LifeState, revealStep, type TurnLog } from '../../core/life/state';
import { turnKind } from '../lifeEvent';

export type TurnPlan = 'final' | 'reveal' | 'card' | 'bought' | 'rest' | 'job' | 'exam' | 'walk';

type Shown = Pick<LifeState, 'last' | 'stage'>;

export function turnPlan(log: TurnLog, stage: number, shown: Shown | null): TurnPlan {
  if (shown !== null && isSameTurn(shown, log, stage)) {
    return revealStep(log) >= 2 ? 'final' : 'reveal';
  }
  if (log.card != null) return 'card';
  if (log.bought != null && log.roll === 0) return 'bought';
  if (log.rest != null) return 'rest';
  if (log.job != null) return 'job';
  if (log.exam != null) return 'exam';
  return 'walk';
}

function isSameTurn(shown: Shown, log: TurnLog, stage: number): boolean {
  const drawn = shown.last;
  if (drawn === null) return false;

  return (
    (drawn.advancedFrom ?? shown.stage) === (log.advancedFrom ?? stage) &&
    turnKind(drawn) === turnKind(log) &&
    drawn.player === log.player &&
    drawn.from === log.from &&
    drawn.to === log.to &&
    drawn.roll === log.roll
  );
}
