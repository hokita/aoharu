import type { LifeState, Player } from '@aoharu/life-core';
import {
  createRoom,
  playerIndexOf,
  type Room,
  seatOfPlayer,
  type TurnMove,
  turnAllowed,
} from '@aoharu/life-core';

export interface Seating {
  readonly room: Room;
  readonly clientId: string;
}

export interface PlayGate extends Seating {
  readonly resyncing: boolean;
}

export function mayPlay(table: PlayGate, move: TurnMove): boolean {
  return !table.resyncing && turnAllowed(table.room, table.clientId, move);
}

export interface TableView extends PlayGate {
  readonly state: LifeState | null;
  readonly pending: readonly LifeState[];
  readonly halted: boolean;
  readonly animating: boolean;
}

export interface LifeTable extends TableView {
  room: Room;
  clientId: string;
  state: LifeState | null;
  pending: LifeState[];
  halted: boolean;
  animating: boolean;
  rendered: boolean;
  leaving: boolean;
  stalled: boolean;
  resyncing: boolean;
}

export function createTable(): LifeTable {
  return {
    room: createRoom(),
    clientId: '',
    state: null,
    pending: [],
    halted: false,
    animating: false,
    rendered: false,
    leaving: false,
    stalled: false,
    resyncing: false,
  };
}

export function myIndex(table: Seating): number | null {
  return playerIndexOf(table.room, table.clientId);
}

export function seatOf(table: Seating, player: number): number {
  return seatOfPlayer(table.room, player) ?? player;
}

export function seatedPlayer(table: Seating & { readonly state: LifeState | null }): Player | null {
  const state = table.state;
  const mine = myIndex(table);
  if (state === null || mine === null || mine >= state.players.length) return null;
  return state.players[mine];
}
