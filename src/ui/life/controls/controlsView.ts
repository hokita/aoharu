import { REST_STRESS_MIN } from '../../../core/life/board';
import { handOf } from '../../../core/life/cards';
import type { Player } from '../../../core/life/state';
import type { SpinMode } from '../../lifeDice';

export interface TableGate {
  halted: boolean;
  animating: boolean;
  queued: number;
  covered: boolean;
}

function held(gate: TableGate): boolean {
  return gate.halted || gate.animating || gate.queued > 0 || gate.covered;
}

export function spinState(
  gate: TableGate,
  turn: { myTurn: boolean; tumbling: boolean },
): { mode: SpinMode; dropTumble: boolean } {
  if (gate.halted || gate.covered || !turn.myTurn || gate.queued > 0) {
    return { mode: 'disabled', dropTumble: true };
  }
  if (gate.animating) return { mode: 'disabled', dropTumble: false };
  return { mode: turn.tumbling ? 'throw' : 'roll', dropTumble: false };
}

export interface SideButtonView {
  visible: boolean;
  live: boolean;
  count?: string;
}

export function cardsButtonView(
  gate: TableGate,
  seat: { seated: boolean; player: Player | null; canUse: () => boolean },
): Required<SideButtonView> {
  return {
    visible: seat.seated,
    count: seat.player === null ? '' : `${handOf(seat.player).length}まい`,
    live: seat.seated && !held(gate) && seat.canUse(),
  };
}

export function restButtonView(
  gate: TableGate,
  seat: { player: Player | null; tumbling: boolean; canRest: () => boolean },
): SideButtonView {
  const visible = seat.player !== null && seat.player.stats.stress >= REST_STRESS_MIN;
  return { visible, live: visible && !held(gate) && !seat.tumbling && seat.canRest() };
}
