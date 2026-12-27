import { trimToCodePoints } from '../leaderboard';
import { AWARD_BONUS, type Award, awardsOf } from './awards';
import { GOAL_INDEX } from './board';
import { MAX_TEXT_LENGTH, SEAT_COUNT } from './limits';
import { parseLifeState } from './parse';
import { CHILD_BONUS, childrenOf } from './romance';
import {
  canBuy,
  canPlay,
  canRest,
  createLife,
  type LifeAction,
  type LifeState,
  mustChoose,
  mustExam,
  reduce,
  revealStep,
} from './state';
import { score } from './stats';

export { SEAT_COUNT } from './limits';

export const SEAT_LABELS = ['P1', 'P2', 'P3', 'P4'];

export interface Room {
  phase: 'lobby' | 'playing';
  seats: (string | null)[];
  names: (string | null)[];
  owners: string[];
  state: LifeState | null;
  version: number;
}

export function createRoom(): Room {
  return {
    phase: 'lobby',
    seats: Array.from({ length: SEAT_COUNT }, () => null),
    names: Array.from({ length: SEAT_COUNT }, () => null),
    owners: [],
    state: null,
    version: 0,
  };
}

export function seatOf(room: Room, clientId: string): number | null {
  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

export function seatOfPlayer(room: Room, playerIndex: number): number | null {
  const clientId = room.owners[playerIndex];
  if (typeof clientId !== 'string') return null;

  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

export function nameAt(room: Room, seat: number): string | null {
  const name = room.names[seat];
  if (typeof name !== 'string') return null;

  const clamped = trimToCodePoints(name, MAX_TEXT_LENGTH);
  return clamped.length === 0 ? null : clamped;
}

function nameSlots(room: Room): (string | null)[] {
  return Array.from({ length: SEAT_COUNT }, (_, seat) => nameAt(room, seat));
}

function withCurrentGoal(state: LifeState): LifeState {
  if (state.players.every((p) => !p.goal || p.position === GOAL_INDEX)) return state;

  return {
    ...state,
    players: state.players.map((p) =>
      p.goal && p.position !== GOAL_INDEX ? { ...p, goal: false } : p,
    ),
  };
}

export function claimSeat(room: Room, seat: number, clientId: string, name: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seat < 0 || seat >= SEAT_COUNT) return room;

  const holder = room.seats[seat];
  if (holder !== null && holder !== clientId) return room;

  return {
    ...room,
    seats: room.seats.map((current, index) => {
      if (index === seat) return clientId;
      return current === clientId ? null : current;
    }),
    names: nameSlots(room).map((current, index) => {
      if (index === seat) return name;
      return room.seats[index] === clientId ? null : current;
    }),
  };
}

export function releaseSeat(room: Room, clientId: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seatOf(room, clientId) === null) return room;

  return {
    ...room,
    seats: room.seats.map((current) => (current === clientId ? null : current)),
    names: nameSlots(room).map((current, index) =>
      room.seats[index] === clientId ? null : current,
    ),
  };
}

export function canStart(room: Room): boolean {
  return room.phase === 'lobby' && room.seats.some((holder) => holder !== null);
}

export function startMatch(room: Room): Room {
  if (!canStart(room)) return room;

  const claimed = room.seats
    .map((clientId, seat) => ({ clientId, seat }))
    .filter((entry): entry is { clientId: string; seat: number } => entry.clientId !== null);

  return {
    ...room,
    phase: 'playing',
    names: nameSlots(room),
    owners: claimed.map((entry) => entry.clientId),
    state: createLife(claimed.map((entry) => nameAt(room, entry.seat) ?? SEAT_LABELS[entry.seat])),
  };
}

export function applySpin(room: Room, action: LifeAction): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(withCurrentGoal(room.state), action) };
}

export function applyChoose(room: Room, job: string): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'choose', job }),
  };
}

export function applyBuy(room: Room, draw: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'buy', draw }) };
}

export function applyPlay(
  room: Room,
  play: { card: string; target?: number; face?: number },
): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'play', ...play }) };
}

export function applyRest(room: Room): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'rest' }),
  };
}

export function canRestNow(room: Room, clientId: string): boolean {
  return room.state !== null && isMyTurn(room, clientId) && canRest(room.state);
}

export function canUseCards(room: Room, clientId: string): boolean {
  if (!isRenderable(room) || room.state === null) return false;
  if (room.owners[room.state.turn] !== clientId) return false;
  const last = room.state.last;
  if (last !== null && revealStep(last) < 2) return false;
  return canPlay(room.state) || canBuy(room.state);
}

export function applyExam(room: Room, roll: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'exam', roll }),
  };
}

export function mustChooseJob(room: Room, clientId: string): boolean {
  return room.state !== null && isMyTurn(room, clientId) && mustChoose(room.state);
}

export function mustExamNow(room: Room, clientId: string): boolean {
  return room.state !== null && isMyTurn(room, clientId) && mustExam(room.state);
}

export function applyAdvance(room: Room): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'advance' }) };
}

export function canAdvance(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;

  const last = room.state.last;
  if (last === null || last === undefined) return false;
  if (revealStep(last) >= 2) return false;

  return room.owners[last.player] === clientId;
}

export function resetRoom(room: Room): Room {
  return { ...createRoom(), version: room.version };
}

export function isMatchLive(room: Room): boolean {
  if (room.phase !== 'playing') return false;
  if (room.state === null || !isRenderable(room)) return true;

  return !room.state.finished;
}

export function isMyTurn(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;
  if (room.state.finished) return false;

  return room.owners[room.state.turn] === clientId;
}

export function playerIndexOf(room: Room, clientId: string): number | null {
  const index = room.owners.indexOf(clientId);
  return index === -1 ? null : index;
}

export function isRenderable(room: Room): boolean {
  return room.phase === 'playing' && parseLifeState(room.state, room.owners.length) !== null;
}

export interface Standing {
  name: string;
  index: number;
  total: number;
  awards: Award[];
}

export function rankPlayers(state: LifeState): Standing[] {
  const taken = awardsOf(state.players);
  return state.players
    .map((player, index) => {
      const awards = taken[index] ?? [];
      return {
        name: player.name,
        index,
        total: score(player.stats) + CHILD_BONUS * childrenOf(player) + AWARD_BONUS * awards.length,
        awards,
      };
    })
    .sort((a, b) => b.total - a.total || a.index - b.index);
}
