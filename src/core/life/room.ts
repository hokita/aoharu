import { trimToCodePoints } from '../leaderboard';
import { AWARD_BONUS, type Award, awardsOf } from './awards';
import { GOAL_INDEX, STAGES, TIERS } from './board';
import { cardById, HAND_CAP, MAX_ROLL_DELTA } from './cards';
import { UNIVERSITY_STAGE } from './exam';
import { jobById } from './jobs';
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
  ROULETTE_MAX,
  reduce,
  revealStep,
  SEQ_CEILING,
} from './state';
import { MAX_STAT_MAGNITUDE, STAT_KEYS, score } from './stats';

export const SEAT_COUNT = 4;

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
  if (!Array.isArray(room.seats)) return null;

  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

const MAX_TEXT_LENGTH = 24;

function tooLong(value: string): boolean {
  return [...value].length > MAX_TEXT_LENGTH;
}

export function nameAt(room: Room, seat: number): string | null {
  const names = (room as { names?: unknown }).names;
  if (!Array.isArray(names)) return null;

  const name = names[seat];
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
  if (!isMyTurn(room, clientId)) return false;
  return canRest(room.state as LifeState);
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
  if (!isMyTurn(room, clientId)) return false;
  return mustChoose(room.state as LifeState);
}

export function mustExamNow(room: Room, clientId: string): boolean {
  if (!isMyTurn(room, clientId)) return false;
  return mustExam(room.state as LifeState);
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
  if (!isRenderable(room)) return true;

  return (room.state as LifeState).finished !== true;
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

const MAX_CHILDREN = 99;

export function isRenderable(room: Room): boolean {
  if (room === null || typeof room !== 'object') return false;
  if (room.phase !== 'playing') return false;

  const state = room.state;
  if (state === null || typeof state !== 'object') return false;

  const players = (state as { players?: unknown }).players;
  if (!Array.isArray(players)) return false;
  if (players.length < 1 || players.length > SEAT_COUNT) return false;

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

    if (typeof p.name !== 'string' || p.name.length === 0 || tooLong(p.name)) {
      return false;
    }

    const job = (p as { job?: unknown }).job;
    if (job !== undefined && job !== null && jobById(job) === null) return false;

    const graduated = (p as { graduated?: unknown }).graduated;
    if (graduated !== undefined && graduated !== null && typeof graduated !== 'boolean') {
      return false;
    }

    const cards = (p as { cards?: unknown }).cards;
    if (cards !== undefined) {
      if (!Array.isArray(cards) || cards.length > HAND_CAP) return false;
      if (!cards.every((id) => cardById(id) !== null)) return false;
    }
    const rollDelta = (p as { rollDelta?: unknown }).rollDelta;
    if (
      rollDelta !== undefined &&
      (typeof rollDelta !== 'number' ||
        !Number.isInteger(rollDelta) ||
        Math.abs(rollDelta) > MAX_ROLL_DELTA)
    ) {
      return false;
    }
    const forcedRoll = (p as { forcedRoll?: unknown }).forcedRoll;
    if (
      forcedRoll !== undefined &&
      forcedRoll !== null &&
      (typeof forcedRoll !== 'number' ||
        !Number.isInteger(forcedRoll) ||
        forcedRoll < 1 ||
        forcedRoll > ROULETTE_MAX)
    ) {
      return false;
    }
    const shield = (p as { shield?: unknown }).shield;
    if (shield !== undefined && typeof shield !== 'boolean') return false;

    const partner = (p as { partner?: unknown }).partner;
    if (
      partner !== undefined &&
      partner !== 'none' &&
      partner !== 'dating' &&
      partner !== 'married'
    ) {
      return false;
    }

    const children = (p as { children?: unknown }).children;
    if (children !== undefined) {
      if (typeof children !== 'number' || !Number.isInteger(children)) return false;
      if (children < 0 || children > MAX_CHILDREN) return false;
    }
  }

  const turn = (state as { turn?: unknown }).turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn)) return false;
  if (turn < 0 || turn >= players.length) return false;

  const stage = (state as { stage?: unknown }).stage;
  if (typeof stage !== 'number' || !Number.isInteger(stage)) return false;
  if (stage < 0 || stage >= STAGES.length) return false;

  const seq = (state as { seq?: unknown }).seq;
  if (seq !== undefined) {
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0 || seq >= SEQ_CEILING) {
      return false;
    }
  }

  if (stage === UNIVERSITY_STAGE) {
    for (const player of players) {
      const p = player as { job?: unknown; graduated?: unknown };
      if (p.job != null && p.graduated === undefined) return false;
    }
  }

  const last = (state as { last?: unknown }).last;
  if (last !== null) {
    if (typeof last !== 'object') return false;
    const l = last as {
      player?: unknown;
      roll?: unknown;
      from?: unknown;
      to?: unknown;
      event?: unknown;
      advancedFrom?: unknown;
      step?: unknown;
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
    if (l.to < l.from) return false;

    const advancedFrom = l.advancedFrom;
    if (advancedFrom !== null) {
      if (
        typeof advancedFrom !== 'number' ||
        !Number.isInteger(advancedFrom) ||
        advancedFrom < 0 ||
        advancedFrom >= STAGES.length
      ) {
        return false;
      }
    }

    if (l.event !== null) {
      if (typeof l.event !== 'object') return false;
      const e = l.event as { label?: unknown; effects?: unknown };
      if (typeof e.label !== 'string' || e.label.length === 0 || tooLong(e.label)) {
        return false;
      }
      if (typeof e.effects !== 'object' || e.effects === null || Array.isArray(e.effects)) {
        return false;
      }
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

      const others = (e as { others?: unknown }).others;
      if (others !== undefined) {
        if (typeof others !== 'object' || others === null || Array.isArray(others)) return false;
        if (
          !Object.values(others).every(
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

    const tier = (l as { tier?: unknown }).tier;
    if (tier !== undefined && !(TIERS as readonly unknown[]).includes(tier)) return false;

    if (l.step !== undefined) {
      if (typeof l.step !== 'number' || !Number.isInteger(l.step)) return false;
      if (l.step < 0 || l.step > 2) return false;
    }

    const logSeq = (l as { seq?: unknown }).seq;
    if (logSeq !== undefined) {
      if (
        typeof logSeq !== 'number' ||
        !Number.isSafeInteger(logSeq) ||
        logSeq < 0 ||
        logSeq >= SEQ_CEILING
      ) {
        return false;
      }
    }

    const logJob = (l as { job?: unknown }).job;
    if (logJob !== undefined && logJob !== null && jobById(logJob) === null) return false;

    const logExam = (l as { exam?: unknown }).exam;
    if (logExam !== undefined && logExam !== null) {
      if (typeof logExam !== 'object') return false;
      const face = (value: unknown): boolean =>
        typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= ROULETTE_MAX;
      const ex = logExam as { roll?: unknown; required?: unknown; passed?: unknown };
      if (!face(ex.roll) || !face(ex.required) || typeof ex.passed !== 'boolean') return false;
    }

    const logCard = (l as { card?: unknown }).card;
    if (logCard !== undefined && logCard !== null) {
      if (typeof logCard !== 'object') return false;
      const c = logCard as { id?: unknown; target?: unknown; left?: unknown };
      if (cardById(c.id) === null) return false;
      if (
        typeof c.left !== 'number' ||
        !Number.isInteger(c.left) ||
        c.left < 0 ||
        c.left >= HAND_CAP
      ) {
        return false;
      }
      if (
        c.target !== undefined &&
        (typeof c.target !== 'number' ||
          !Number.isInteger(c.target) ||
          c.target < 0 ||
          c.target >= players.length)
      ) {
        return false;
      }
    }
    const logRest = (l as { rest?: unknown }).rest;
    if (logRest !== undefined && logRest !== null) {
      if (typeof logRest !== 'object') return false;
      const shed = (logRest as { stress?: unknown }).stress;
      if (
        typeof shed !== 'number' ||
        !Number.isInteger(shed) ||
        shed < 0 ||
        shed > MAX_STAT_MAGNITUDE
      ) {
        return false;
      }
    }

    const bought = (l as { bought?: unknown }).bought;
    if (bought !== undefined && cardById(bought) === null) return false;
    const logShielded = (l as { shielded?: unknown }).shielded;
    if (logShielded !== undefined && logShielded !== true) return false;
    const logHandFull = (l as { handFull?: unknown }).handFull;
    if (logHandFull !== undefined && logHandFull !== true) return false;
    const logPaid = (l as { paid?: unknown }).paid;
    if (
      logPaid !== undefined &&
      (typeof logPaid !== 'number' ||
        !Number.isInteger(logPaid) ||
        logPaid < 0 ||
        logPaid > MAX_STAT_MAGNITUDE)
    ) {
      return false;
    }
  }

  return true;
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
