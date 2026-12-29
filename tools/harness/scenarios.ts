import {
  applyAdvance,
  applyChoose,
  applyExam,
  applySpin,
  canChoose,
  claimSeat,
  createRoom,
  type HostedRoom,
  JOBS,
  type LifeState,
  mustChoose,
  mustExam,
  PARTNER_NAMES,
  type Room,
  revealStep,
  STAGES,
  START_STATS,
  startMatch,
} from '@aoharu/life-core';
import { type RoomSummary, roomSummary } from '../../src/core/lobbyView';
import { luckDowngraded } from '../../src/ui/lifeEvent';

import type { RoomScenario } from './scenarioNames';

export const HARNESS_CLIENT_ID = 'me';
export const HARNESS_NAME = 'あおい';
export const HARNESS_ROOM_ID = 'HARNES';

const PLAYERS = [
  { id: HARNESS_CLIENT_ID, name: HARNESS_NAME },
  { id: 'c2', name: 'はると' },
  { id: 'c3', name: 'さくら' },
  { id: 'c4', name: 'ゆう' },
];
const GAME_SPINS = [
  { roll: 3, draw: 0.2 },
  { roll: 5, draw: 0.6 },
  { roll: 2, draw: 0.4 },
  { roll: 4, draw: 0.8 },
];
const RESULT_ROLL = 6;
const RESULT_DRAW = 0.5;
const MAX_TURNS = 2000;

function seated(count: number): Room {
  return PLAYERS.slice(0, count).reduce(
    (room, player, seat) => claimSeat(room, seat, player.id, player.name),
    createRoom(),
  );
}

function settle(room: Room): Room {
  let settled = room;
  while (settled.state?.last && revealStep(settled.state.last) < 2) {
    settled = applyAdvance(settled);
  }
  return settled;
}

function spin(room: Room, roll: number, draw: number, nameDraw = 0): Room {
  return applySpin(room, { type: 'spin', roll, draw, nameDraw });
}

function firstChoosableJob(state: LifeState): string {
  const player = state.players[state.turn];
  const job = JOBS.find((candidate) => canChoose(candidate, player.stats, player.graduated));
  if (job === undefined) throw new Error(`no job fits ${player.name}`);
  return job.id;
}

function playTurn(room: Room, state: LifeState): Room {
  if (mustExam(state)) return applyExam(room, RESULT_ROLL);
  if (mustChoose(state)) return applyChoose(room, firstChoosableJob(state));
  return settle(spin(room, RESULT_ROLL, RESULT_DRAW));
}

function playToEnd(start: Room): Room {
  let room = start;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const state = room.state;
    if (state === null || state.finished) return room;
    room = playTurn(room, state);
  }
  throw new Error(`match did not finish within ${MAX_TURNS} turns`);
}

function untilMyTurnTo(decide: (state: LifeState) => boolean): Room {
  let room = startMatch(seated(PLAYERS.length));
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const state = room.state;
    if (state === null || state.finished) break;
    if (state.turn === 0 && decide(state)) return room;
    room = playTurn(room, state);
  }
  throw new Error('the harness player never reached that decision');
}

function midGame(): Room {
  return GAME_SPINS.reduce(
    (room, { roll, draw }) => settle(spin(room, roll, draw)),
    startMatch(seated(PLAYERS.length)),
  );
}

function revealingEvent(): Room {
  for (const draw of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    for (let roll = 1; roll <= 6; roll++) {
      const room = spin(midGame(), roll, draw);
      if (room.state?.last?.event) return room;
    }
  }
  throw new Error('no spin from the mid-game room lands on an event');
}

const FIRST_LOVE = { roll: 2, draw: 0.99 };
const FIRST_BREAK = { roll: 4, draw: 0.99 };
const QUIET_TURN = { roll: 1, draw: 0.5 };
const PARTNER = 'みずき';

function drawFor(name: string): number {
  const playerNames = PLAYERS.map((player) => player.name);
  const free = PARTNER_NAMES.filter((candidate) => !playerNames.includes(candidate));
  return (free.indexOf(name) + 0.5) / free.length;
}

function fallInLove(room: Room): Room {
  return spin(room, FIRST_LOVE.roll, FIRST_LOVE.draw, drawFor(PARTNER));
}

function quietTurns(room: Room, turns: number): Room {
  let played = room;
  for (let turn = 0; turn < turns; turn++) {
    played = settle(spin(played, QUIET_TURN.roll, QUIET_TURN.draw));
  }
  return played;
}

function myRomance(): Room {
  return fallInLove(startMatch(seated(PLAYERS.length)));
}

function watchedRomance(): Room {
  return fallInLove(quietTurns(startMatch(seated(PLAYERS.length)), 1));
}

function breakingUp(): Room {
  const inLove = settle(myRomance());
  return spin(quietTurns(inLove, PLAYERS.length - 1), FIRST_BREAK.roll, FIRST_BREAK.draw);
}

const HELD_CARDS = ['boots', 'mischief'];

function holdingCards(): Room {
  const room = midGame();
  const state = room.state;
  if (state === null || state.turn !== 0)
    throw new Error('the mid-game room is not on the harness turn');
  const players = state.players.map((player, index) =>
    index === 0 ? { ...player, cards: HELD_CARDS } : player,
  );
  return { ...room, state: { ...state, players } };
}

const FAMILIES = [
  { partner: 'married', partnerName: 'ひなた', children: 2, job: 'doctor' },
  { partner: 'dating', partnerName: 'なぎさ', children: 0 },
  { partner: 'married', partnerName: 'そら', children: 0 },
  { partner: 'none', partnerName: null, children: 0, job: 'artist' },
] as const;

function withFamilies(): Room {
  const room = midGame();
  const state = room.state;
  if (state === null) throw new Error('the mid-game room has no match');
  const players = state.players.map((player, index) => ({ ...player, ...FAMILIES[index] }));
  return { ...room, state: { ...state, players } };
}

const STRESSED = 120;
const STRESSED_DRAWS = [0.1, 0.3, 0.5, 0.7, 0.9, 0.99];

function stressedOnMyTurn(room: Room): Room {
  const state = room.state;
  if (state === null || state.turn !== 0) throw new Error('the room is not on the harness turn');
  const players = state.players.map((player, index) =>
    index === 0 ? { ...player, stats: { ...player.stats, stress: STRESSED } } : player,
  );
  return { ...room, state: { ...state, players } };
}

function stressedRomance(): Room {
  const inLove = quietTurns(settle(myRomance()), PLAYERS.length - 1);
  const stressed = stressedOnMyTurn(inLove);
  for (const draw of STRESSED_DRAWS) {
    for (let roll = 1; roll <= 6; roll++) {
      const room = spin(stressed, roll, draw, drawFor(PARTNER));
      const state = room.state;
      const last = state?.last;
      if (state == null || last == null || last.partnerName === undefined) continue;
      if (luckDowngraded(last, STAGES[state.stage].board[last.to])) return room;
    }
  }
  throw new Error('no stressed spin lands on a downgraded romance');
}

const LONGEST_NAMES = [
  'ながいなまえのあおい',
  'ながいなまえのはると',
  'ながいなまえのさくら',
  'ながいなまえのゆうき',
];

function withLongestNames(room: Room): Room {
  const state = room.state;
  if (state === null) throw new Error('the room has no match to rename');
  const players = state.players.map((player, index) => ({ ...player, name: LONGEST_NAMES[index] }));
  return {
    ...room,
    names: room.names.map((name, seat) => (name === null ? null : LONGEST_NAMES[seat])),
    state: { ...state, players },
  };
}

function tiedAtTheTop(room: Room): Room {
  const state = room.state;
  if (state === null) throw new Error('the room has no match to tie');
  const even = { ...START_STATS, money: 100, smart: 100, stress: 0 };
  const shapes = [
    { ...even, money: 101 },
    { ...even, smart: 101 },
    { ...START_STATS, money: 0, stress: -1 },
    { ...START_STATS, money: 0 },
  ];
  const players = state.players.map((player, index) => ({
    ...player,
    stats: shapes[index],
    partner: 'none' as const,
    children: 0,
  }));
  return { ...room, state: { ...state, players } };
}

const BUILDERS: Record<RoomScenario, () => Room> = {
  'result-long': () =>
    tiedAtTheTop(withLongestNames(playToEnd(startMatch(seated(PLAYERS.length))))),
  'status-long': () => withLongestNames(withFamilies()),
  lobby: () => seated(3),
  'lobby-next': () => seated(3),
  room: () => seated(3),
  game: midGame,
  event: revealingEvent,
  romance: myRomance,
  'romance-watch': watchedRomance,
  breakup: breakingUp,
  'romance-stressed': stressedRomance,
  result: () => playToEnd(startMatch(seated(PLAYERS.length))),
  job: () => untilMyTurnTo(mustChoose),
  exam: () => untilMyTurnTo(mustExam),
  hand: holdingCards,
  'hand-target': holdingCards,
  status: withFamilies,
  stressed: () => stressedOnMyTurn(midGame()),
};

export function scenarioRoom(name: RoomScenario): HostedRoom {
  const room = BUILDERS[name]();
  return {
    ...room,
    version: room.version + 1,
    code: HARNESS_ROOM_ID,
    hostUid: HARNESS_CLIENT_ID,
    members: room.seats.filter((uid): uid is string => uid !== null),
    updatedAt: 0,
    turnDeadline: null,
  };
}

export const HARNESS_FRIENDS: ReadonlySet<string> = new Set(['pal-uid']);

const MORE_OPEN_ROOMS = 8;

function moreOpenRooms(now: number): RoomSummary[] {
  return Array.from({ length: MORE_OPEN_ROOMS }, (_, i) => ({
    id: `MORE${i + 2}${i + 2}`,
    phase: 'lobby',
    members: [`m${i}`],
    freeSeats: 3,
    updatedAt: now - 1_500_000 - i * 60_000,
  }));
}

export function lobbyRooms(now: number, crowded: boolean): RoomSummary[] {
  return [
    roomSummary(HARNESS_ROOM_ID, { ...scenarioRoom('lobby'), updatedAt: now - 30_000 }),
    { id: 'PALS23', phase: 'lobby', members: ['pal-uid'], freeSeats: 3, updatedAt: now - 60_000 },
    { id: 'OPEN45', phase: 'lobby', members: ['a', 'b'], freeSeats: 2, updatedAt: now - 90_000 },
    { id: 'OPEN67', phase: 'lobby', members: ['c'], freeSeats: 3, updatedAt: now - 400_000 },
    {
      id: 'OPEN89',
      phase: 'lobby',
      members: ['d', 'e', 'f'],
      freeSeats: 1,
      updatedAt: now - 500_000,
    },
    { id: 'QUIET2', phase: 'lobby', members: ['g'], freeSeats: 3, updatedAt: now - 900_000 },
    { id: 'QUIET3', phase: 'lobby', members: ['h', 'i'], freeSeats: 2, updatedAt: now - 1_200_000 },
    ...(crowded ? moreOpenRooms(now) : []),
  ];
}
