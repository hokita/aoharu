import { applySpin, type HostedRoom, mayAct, STAGES, turnAllowed } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { hostedRoom } from './support/fakeRoomBackend';
import { lobbyWith, playing } from './support/roomFixtures';

const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);
const NOW = 1000;

function revealing(): HostedRoom {
  const room = hostedRoom(playing([0, 'a'], [1, 'b']), { updatedAt: NOW });
  return {
    ...room,
    ...applySpin(room, { type: 'spin', roll: EVENT_ROLL, draw: 0.5, nameDraw: 0 }),
  };
}

describe('turnAllowed', () => {
  it('holds the next player back while the roller is still revealing an event', () => {
    const room = revealing();

    expect(turnAllowed(room, 'b', 'spin')).toBe(false);
    expect(turnAllowed(room, 'b', 'rest')).toBe(false);
    expect(turnAllowed(room, 'b', 'buy')).toBe(false);
    expect(turnAllowed(room, 'a', 'advance')).toBe(true);
    expect(turnAllowed(room, 'b', 'advance')).toBe(false);
  });

  it('lets the player whose turn it is spin on a quiet board', () => {
    const room = hostedRoom(playing([0, 'a'], [1, 'b']));

    expect(turnAllowed(room, 'a', 'spin')).toBe(true);
    expect(turnAllowed(room, 'b', 'spin')).toBe(false);
  });
});

describe('mayAct', () => {
  const lobby = () => hostedRoom(lobbyWith([0, 'a', 'あか']), { updatedAt: NOW });

  it('lets only a member start the match', () => {
    expect(mayAct(lobby(), 'a', { type: 'start' }, NOW)).toBe(true);
    expect(mayAct(lobby(), 'z', { type: 'start' }, NOW)).toBe(false);
  });

  it('allows create only where no table exists', () => {
    expect(mayAct(null, 'a', { type: 'create' }, NOW)).toBe(true);
    expect(mayAct(lobby(), 'a', { type: 'create' }, NOW)).toBe(false);
    expect(mayAct(null, 'a', { type: 'start' }, NOW)).toBe(false);
  });

  it('refuses everyone a turn move while a reveal is pending, members included', () => {
    expect(mayAct(revealing(), 'b', { type: 'spin' }, NOW)).toBe(false);
    expect(mayAct(revealing(), 'z', { type: 'advance' }, NOW)).toBe(false);
  });
});
