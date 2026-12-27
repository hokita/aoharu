import {
  applyAdvance,
  applySpin,
  canSkip,
  claimSeat,
  createRoom,
  GOAL_INDEX,
  type HostedRoom,
  nextDeadline,
  type Room,
  STAGES,
  STALL_GRACE_MS,
  stalledReveal,
  startMatch,
  TURN_SECONDS,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { hostedRoom } from './support/fakeRoomBackend';

const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);
const QUIET_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier === null);
const TURN_MS = TURN_SECONDS * 1000;
const T = 1_000_000;
const DEADLINE = T + TURN_MS;
const online = { a: 'online', b: 'online' } as const;
const aAway = { a: 'offline', b: 'online' } as const;

function lobby(): HostedRoom {
  return hostedRoom(claimSeat(claimSeat(createRoom(), 0, 'a', 'あか'), 1, 'b', 'あお'));
}

function playing(over: Partial<HostedRoom> = {}): HostedRoom {
  return { ...lobby(), ...startMatch(lobby()), turnDeadline: DEADLINE, ...over };
}

function revealing(over: Partial<HostedRoom> = {}): HostedRoom {
  const room = playing(over);
  return { ...room, ...applySpin(room, { type: 'spin', roll: EVENT_ROLL, draw: 0.5 }) };
}

const withMove = (room: HostedRoom, next: Room): HostedRoom => ({ ...room, ...next });

describe('nextDeadline', () => {
  it('gives the first player a full turn from the moment the match starts', () => {
    const started = withMove(lobby(), startMatch(lobby()));

    expect(nextDeadline(lobby(), started, T + 120_000)).toBe(T + 120_000 + TURN_MS);
  });

  it('clears the deadline whenever the room is back in the lobby', () => {
    expect(nextDeadline(playing(), lobby(), T)).toBeNull();
  });

  it('starts a fresh deadline for a new reveal and for every finished turn', () => {
    const room = playing();
    const now = T + 5_000;
    const spun = withMove(room, applySpin(room, { type: 'spin', roll: EVENT_ROLL, draw: 0.5 }));
    const quiet = withMove(room, applySpin(room, { type: 'spin', roll: QUIET_ROLL, draw: 0.5 }));

    expect(nextDeadline(room, spun, now)).toBe(now + TURN_MS);
    expect(nextDeadline(room, quiet, now)).toBe(now + TURN_MS);
  });

  it('keeps the deadline through a half-finished reveal, then renews it when the reveal ends', () => {
    const spun = revealing();
    const half = withMove(spun, applyAdvance(spun));
    const done = withMove(half, applyAdvance(half));
    const now = T + 70_000;

    expect(nextDeadline(spun, half, now)).toBe(DEADLINE);
    expect(nextDeadline(half, done, now)).toBe(now + TURN_MS);
  });

  it('leaves the deadline alone for a commit that ends no turn', () => {
    const room = playing();
    const same = { ...room, version: room.version + 1 };

    expect(nextDeadline(room, same, T + 9_000)).toBe(DEADLINE);
  });

  it('renews the deadline when the only player short of the goal moves again', () => {
    const base = playing();
    const state = base.state;
    const atGoal = { goal: true, position: GOAL_INDEX };
    const alone = state && {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? p : { ...p, ...atGoal })),
    };
    const room = { ...base, state: alone };
    const now = T + 30_000;

    const spun = withMove(room, applySpin(room, { type: 'spin', roll: QUIET_ROLL, draw: 0.5 }));
    const renewed = nextDeadline(room, spun, now);

    expect(spun.state?.turn).toBe(0);
    expect(renewed).toBe(now + TURN_MS);
    expect(canSkip({ ...spun, turnDeadline: renewed }, DEADLINE, aAway)).toBe(false);
  });
});

describe('canSkip', () => {
  it('lets the table skip an offline owner from the deadline on', () => {
    expect(canSkip(playing(), DEADLINE - 1, aAway)).toBe(false);
    expect(canSkip(playing(), DEADLINE, aAway)).toBe(true);
  });

  it('treats an owner with no presence at all as offline', () => {
    expect(canSkip(playing(), DEADLINE, { b: 'online' })).toBe(true);
  });

  it('skips an owner who left the room even while still connected', () => {
    expect(canSkip(playing({ members: ['b'] }), DEADLINE, online)).toBe(true);
  });

  it('gives an online owner the grace period on top of the deadline', () => {
    expect(canSkip(playing(), DEADLINE + STALL_GRACE_MS - 1, online)).toBe(false);
    expect(canSkip(playing(), DEADLINE + STALL_GRACE_MS, online)).toBe(true);
  });

  it('never skips while a reveal is pending, in the lobby, or after the match', () => {
    const room = playing();
    const over = { ...room, state: room.state && { ...room.state, finished: true } };

    expect(canSkip(revealing(), DEADLINE * 2, aAway)).toBe(false);
    expect(canSkip(lobby(), DEADLINE * 2, aAway)).toBe(false);
    expect(canSkip(over, DEADLINE * 2, aAway)).toBe(false);
  });
});

describe('stalledReveal', () => {
  it('opens after the grace period when the roller is offline', () => {
    expect(stalledReveal(revealing(), DEADLINE + STALL_GRACE_MS - 1, aAway)).toBe(false);
    expect(stalledReveal(revealing(), DEADLINE + STALL_GRACE_MS, aAway)).toBe(true);
  });

  it('stays shut while the roller is online and still a member', () => {
    expect(stalledReveal(revealing(), DEADLINE * 10, online)).toBe(false);
  });

  it('opens after the grace period when the roller left the room while connected', () => {
    expect(stalledReveal(revealing({ members: ['b'] }), DEADLINE + STALL_GRACE_MS, online)).toBe(
      true,
    );
  });

  it('is false when no reveal is pending', () => {
    expect(stalledReveal(playing(), DEADLINE * 10, aAway)).toBe(false);
  });
});
