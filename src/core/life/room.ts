// The room four players share: who holds which seat, and the match running
// between them. Pure and serializable like the state it wraps — the Firestore
// document is this value and nothing else.
//
// Every transition is total: it returns the room unchanged rather than
// throwing when an action does not apply. A rejected action is normal here,
// because two devices can tap the same button at the same moment.

import { GOAL_INDEX } from './board';
import { createLife, type LifeAction, type LifeState, reduce } from './state';
import { STAT_KEYS, score } from './stats';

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
 * The longest free-text string isRenderable accepts: a player's name (the
 * game's own names are P1..P4) or an event's label (the longest of the
 * board's own is 8 characters). Bounded so neither can be used to blow up
 * the centred banner or the event popup, which has no wordWrap on its
 * label.
 */
const MAX_TEXT_LENGTH = 24;

/**
 * The largest magnitude isRenderable accepts for a single stat.
 *
 * Every value already has to be finite, but two finite values can still
 * sum to Infinity in score()'s addition — 1e9 is nowhere near a real
 * match's numbers (START_STATS.money is 100) but keeps six stats' worth
 * of headroom well under Number.MAX_VALUE.
 */
const MAX_STAT_MAGNITUDE = 1e9;

/**
 * Whether `room` carries a state the board can actually draw.
 *
 * Firestore rules bound the document's shape but cannot iterate `state.players`
 * or inspect `state.last` field by field, so a malformed-but-rule-legal write
 * can still reach every connected client — crashing `syncTokens`,
 * `renderStats`'s player lookup, or the animation path that replays `last`
 * (`playTurn` / `walk` / `reveal` / `renderEffects`), the last of which runs
 * inside a Phaser tween/timer callback and would stop the whole game loop,
 * not just the board. This is the second layer: it receives untrusted data
 * straight off the network, so it is total and defensive — it must never
 * throw, whatever `room` is, rather than trust the type it's declared to
 * take.
 */
export function isRenderable(room: Room): boolean {
  if (room === null || typeof room !== 'object') return false;
  if (room.phase !== 'playing') return false;

  const state = room.state;
  if (state === null || typeof state !== 'object') return false;

  const players = (state as { players?: unknown }).players;
  if (!Array.isArray(players)) return false;
  if (players.length < 1 || players.length > SEAT_COUNT) return false;

  // owners is state.players's parallel array (see startMatch); a mismatch
  // lets one client read another's slot, including out of bounds.
  const owners = room.owners;
  if (!Array.isArray(owners) || owners.length !== players.length) return false;

  for (const player of players) {
    if (typeof player !== 'object' || player === null) return false;
    const p = player as { position?: unknown; stats?: unknown; name?: unknown };

    if (
      typeof p.position !== 'number' ||
      !Number.isInteger(p.position) ||
      p.position < 0 ||
      p.position > GOAL_INDEX
    ) {
      return false;
    }

    if (typeof p.stats !== 'object' || p.stats === null || Array.isArray(p.stats)) return false;
    // {} passes "is an object", and Object.values({}).every(...) on an empty
    // array is vacuously true — score() would then sum over undefined keys
    // into NaN, and saveBest persists that over a real local best. Requiring
    // every STAT_KEYS entry by name closes that, and bounding magnitude
    // closes the sibling case where every value is individually finite but
    // their sum overflows to Infinity.
    const stats = p.stats as Record<string, unknown>;
    if (
      !STAT_KEYS.every(
        (key) =>
          typeof stats[key] === 'number' &&
          Number.isFinite(stats[key]) &&
          Math.abs(stats[key] as number) <= MAX_STAT_MAGNITUDE,
      )
    ) {
      return false;
    }

    if (typeof p.name !== 'string' || p.name.length === 0 || p.name.length > MAX_TEXT_LENGTH) {
      return false;
    }
  }

  const turn = (state as { turn?: unknown }).turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn)) return false;
  if (turn < 0 || turn >= players.length) return false;

  // `last` drives the whole animation path — LifeScene reads it for whom to
  // move, where from/to, and what popped up — so it needs the same scrutiny
  // as `players`, not just "is a map".
  const last = (state as { last?: unknown }).last;
  if (last !== null) {
    if (typeof last !== 'object') return false;
    const l = last as {
      player?: unknown;
      roll?: unknown;
      from?: unknown;
      to?: unknown;
      event?: unknown;
    };

    if (
      typeof l.player !== 'number' ||
      !Number.isInteger(l.player) ||
      l.player < 0 ||
      l.player >= players.length
    ) {
      return false;
    }
    if (typeof l.roll !== 'number' || !Number.isFinite(l.roll)) return false;
    if (
      typeof l.from !== 'number' ||
      !Number.isInteger(l.from) ||
      l.from < 0 ||
      l.from > GOAL_INDEX
    ) {
      return false;
    }
    if (typeof l.to !== 'number' || !Number.isInteger(l.to) || l.to < 0 || l.to > GOAL_INDEX) {
      return false;
    }
    // walk() only ever hops forward one tile at a time; a `to` behind
    // `from` would still be individually in-bounds but fly the token off
    // the board looking for a path that doesn't exist.
    if (l.to < l.from) return false;

    if (l.event !== null) {
      if (typeof l.event !== 'object') return false;
      const e = l.event as { label?: unknown; effects?: unknown };
      if (typeof e.label !== 'string' || e.label.length === 0 || e.label.length > MAX_TEXT_LENGTH) {
        return false;
      }
      if (typeof e.effects !== 'object' || e.effects === null || Array.isArray(e.effects)) {
        return false;
      }
      // renderEffects draws every present value straight into the popup via
      // String(delta) — total, so this cannot reopen the crash vector, but
      // an unbounded value (Firestore allows a value up to ~1MiB) would
      // still be drawn on every client, the same reasoning that bounds
      // player.name and event.label above.
      const effects = e.effects as Record<string, unknown>;
      if (
        !Object.values(effects).every(
          (value) =>
            typeof value === 'number' &&
            Number.isFinite(value) &&
            Math.abs(value) <= MAX_STAT_MAGNITUDE,
        )
      ) {
        return false;
      }
    }
  }

  return true;
}

/** Final standings: descending by score, ties broken by ascending player index. */
export function rankPlayers(state: LifeState): { name: string; index: number; total: number }[] {
  return state.players
    .map((player, index) => ({ name: player.name, index, total: score(player.stats) }))
    .sort((a, b) => b.total - a.total || a.index - b.index);
}
