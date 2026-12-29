import type { LifeState, Player, TurnLog } from '@aoharu/life-core';
import {
  applySpin,
  claimSeat,
  createRoom,
  isRenderable,
  JOB_STAGE,
  parseLifeState,
  parsePlayer,
  parseRoom,
  parseTurnLog,
  type Room,
  SEAT_LABELS,
  START_STATS,
  startMatch,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';

export function player(name: string, stats = START_STATS): Player {
  return {
    id: name,
    name,
    position: 0,
    stats,
    goal: false,
    job: null,
    graduated: null,
    partner: 'none',
    partnerName: null,
    children: 0,
    cards: [],
    rollDelta: 0,
    forcedRoll: null,
    shield: false,
  };
}

export function stateWith(...players: Player[]): LifeState {
  return { players, turn: 0, stage: 0, last: null, finished: false, seq: 0, turnCount: 0 };
}

export function lobbyWith(...claims: [number, string, string?][]): Room {
  return claims.reduce(
    (room, [seat, clientId, name]) => claimSeat(room, seat, clientId, name ?? SEAT_LABELS[seat]),
    createRoom(),
  );
}

export function playing(...claims: [number, string, string?][]): Room {
  return startMatch(lobbyWith(...claims));
}

export function liveState(room: Room): LifeState {
  if (room.state === null) throw new Error('the room has no match in play');
  return room.state;
}

export function parsedRoom(data: unknown): Room {
  const room = parseRoom(data);
  if (room === null) throw new Error('the document does not parse as a room');
  return room;
}

export function lastLike(overrides: Record<string, unknown>): Record<string, unknown> {
  return { player: 0, roll: 1, from: 0, to: 0, event: null, advancedFrom: null, ...overrides };
}

export function spun(): Room {
  return applySpin(playing([0, 'a'], [1, 'b']), { type: 'spin', roll: 3, draw: 0.5, nameDraw: 0 });
}

export function atJobStage(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...liveState(room), stage: JOB_STAGE } };
}

export function atUniversity(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...liveState(room), stage: UNIVERSITY_STAGE } };
}

export function parsedPlayer(data: unknown): Player {
  const parsed = parsePlayer(data);
  if (parsed === null) throw new Error('the document does not parse as a player');
  return parsed;
}

export function parsedLog(data: unknown, playerCount = 1): TurnLog {
  const parsed = parseTurnLog(data, playerCount);
  if (parsed === null) throw new Error('the document does not parse as a turn log');
  return parsed;
}

export function parsedState(data: unknown, playerCount = 1): LifeState {
  const parsed = parseLifeState(data, playerCount);
  if (parsed === null) throw new Error('the document does not parse as a match');
  return parsed;
}

export function renders(data: unknown): boolean {
  const room = parseRoom(data);
  return room !== null && isRenderable(room);
}
