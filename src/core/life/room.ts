// The room four players share: who holds which seat, and the match running
// between them. Pure and serializable like the state it wraps — the Firestore
// document is this value and nothing else.
//
// Every transition is total: it returns the room unchanged rather than
// throwing when an action does not apply. A rejected action is normal here,
// because two devices can tap the same button at the same moment.

import { createLife, type LifeAction, type LifeState, reduce } from './state';
import { score } from './stats';

export const SEAT_COUNT = 4;

/** Seat labels, which double as player names once a match starts. */
export const SEAT_LABELS = ['P1', 'P2', 'P3', 'P4'];

export interface Room {
  phase: 'lobby' | 'playing';
  /** Length SEAT_COUNT: the clientId holding each seat, or null. */
  seats: (string | null)[];
  /** Parallel to state.players: the clientId owning each player. */
  owners: string[];
  /** Null while in the lobby. */
  state: LifeState | null;
  /**
   * Optimistic-concurrency guard, bumped only by `commitRoom`. Every
   * transition here preserves it: which write wins is not game logic.
   */
  version: number;
}

export function createRoom(): Room {
  return {
    phase: 'lobby',
    seats: Array.from({ length: SEAT_COUNT }, () => null),
    owners: [],
    state: null,
    version: 0,
  };
}

/** The seat `clientId` holds, or null. Seat 0 is a real answer, not falsy. */
export function seatOf(room: Room, clientId: string): number | null {
  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

/**
 * Claims `seat` for `clientId`.
 *
 * A client holds at most one seat, so claiming a second releases the first —
 * otherwise a mis-tap would strand a seat only リセット could free.
 */
export function claimSeat(room: Room, seat: number, clientId: string): Room {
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
  };
}

export function releaseSeat(room: Room, clientId: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seatOf(room, clientId) === null) return room;

  return {
    ...room,
    seats: room.seats.map((current) => (current === clientId ? null : current)),
  };
}

/** Whether スタート should be live: a lobby with at least one player. */
export function canStart(room: Room): boolean {
  return room.phase === 'lobby' && room.seats.some((holder) => holder !== null);
}

/**
 * Opens the match.
 *
 * Claimed seats produce both arrays in seat order, so a P1 + P3 room yields
 * two players named P1 and P3. `owners` is the whole bridge between seats and
 * players: it lives here so the reducer never learns that seats exist.
 */
export function startMatch(room: Room): Room {
  if (!canStart(room)) return room;

  const claimed = room.seats
    .map((clientId, seat) => ({ clientId, seat }))
    .filter((entry): entry is { clientId: string; seat: number } => entry.clientId !== null);

  return {
    ...room,
    phase: 'playing',
    owners: claimed.map((entry) => entry.clientId),
    state: createLife(claimed.map((entry) => SEAT_LABELS[entry.seat])),
  };
}

export function applySpin(room: Room, action: LifeAction): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, state: reduce(room.state, action) };
}

/**
 * A fresh lobby that carries `version` forward.
 *
 * Returning `createRoom()` alone would reset the version to 0, and every
 * later commit would fail its guard against the stored document. This is the
 * one trap in this module.
 */
export function resetRoom(room: Room): Room {
  return { ...createRoom(), version: room.version };
}

/** Whether `clientId` may spin right now. */
export function isMyTurn(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;
  if (room.state.finished) return false;

  return room.owners[room.state.turn] === clientId;
}

/** The player index `clientId` owns, or null. Player 0 is a real answer, not falsy. */
export function playerIndexOf(room: Room, clientId: string): number | null {
  const index = room.owners.indexOf(clientId);
  return index === -1 ? null : index;
}

/**
 * Whether `room` carries a state the board can actually draw.
 *
 * Firestore rules bound the document's shape but cannot iterate `state.players`
 * to check each element, so a malformed-but-rule-legal write can still reach
 * every connected client. This is the second layer: it receives untrusted
 * data straight off the network, so it is total and defensive — it must never
 * throw, whatever `room` is, rather than trust the type it's declared to take.
 */
export function isRenderable(room: Room): boolean {
  if (room.phase !== 'playing') return false;

  const state = room.state;
  if (state === null || typeof state !== 'object') return false;

  const players = (state as { players?: unknown }).players;
  if (!Array.isArray(players)) return false;
  if (players.length < 1 || players.length > SEAT_COUNT) return false;

  for (const player of players) {
    if (typeof player !== 'object' || player === null) return false;
    const p = player as { position?: unknown; stats?: unknown };
    if (typeof p.position !== 'number' || !Number.isFinite(p.position)) return false;
    if (typeof p.stats !== 'object' || p.stats === null) return false;
  }

  const turn = (state as { turn?: unknown }).turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn)) return false;
  if (turn < 0 || turn >= players.length) return false;

  return true;
}

/** Final standings: descending by score, ties broken by ascending player index. */
export function rankPlayers(state: LifeState): { name: string; index: number; total: number }[] {
  return state.players
    .map((player, index) => ({ name: player.name, index, total: score(player.stats) }))
    .sort((a, b) => b.total - a.total || a.index - b.index);
}
