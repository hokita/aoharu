import { type LifeState, revealStep, STAGES, type TurnLog } from '@aoharu/life-core';
import {
  dealtTier,
  eventButton,
  luckDowngraded,
  partnerLine,
  type TapPhase,
} from '../../lifeEvent';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import type { EventPanel } from '../panels/event';
import { mayPlay, myIndex, type PlayGate, seatOf } from './lifeTable';

export function eventOwnerText(state: LifeState, player: number, mine: number | null): string {
  if (player === mine) return 'あなたのイベント';
  return `${state.players[player].name} のイベント`;
}

export class EventReveal {
  constructor(
    private readonly table: PlayGate,
    private readonly event: Pick<
      EventPanel,
      'showOwner' | 'showLanding' | 'showStats' | 'showButton'
    >,
  ) {}

  content(log: TurnLog, state: LifeState): void {
    const square = STAGES[state.stage].board[log.to];
    this.owner(state, log.player);
    this.event.showLanding({
      tier: dealtTier(log, square),
      stressNote: luckDowngraded(log, square),
      label: log.event?.label ?? '',
      line: partnerLine(log),
    });
    this.event.showStats(state.players[log.player].stats, log.event ?? null);
    this.phase(log);
  }

  owner(state: LifeState, player: number): void {
    const text = eventOwnerText(state, player, myIndex(this.table));
    this.event.showOwner(text, PLAYER_TEXT_CSS[seatOf(this.table, player)]);
  }

  phase(log: TurnLog, phase: TapPhase = 'ready'): void {
    const armed = log.player === myIndex(this.table) && mayPlay(this.table, 'advance');
    this.event.showButton(eventButton(revealStep(log), armed, phase));
  }
}
