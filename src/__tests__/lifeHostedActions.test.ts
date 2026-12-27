import { actOnRoom, type HostedRoom } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { playing } from './support/roomFixtures';

const NOW = 5_000;
const env = { now: NOW, random: () => 0.5, drawCode: () => 'XYZ789' };

function table(): HostedRoom {
  return {
    ...playing([0, 'a'], [1, 'b']),
    code: 'ABC234',
    hostUid: 'a',
    members: ['a', 'b'],
    updatedAt: NOW,
    turnDeadline: null,
  };
}

describe('actOnRoom', () => {
  it('creates a lobby with a drawn code when no room exists', () => {
    expect(actOnRoom(null, 'a', { type: 'create' }, env)).toEqual({
      ok: true,
      room: expect.objectContaining({
        code: 'XYZ789',
        hostUid: 'a',
        members: ['a'],
        phase: 'lobby',
      }),
    });
  });

  it('returns the refusal instead of a room', () => {
    expect(actOnRoom(table(), 'b', { type: 'spin' }, env)).toEqual({
      ok: false,
      refusal: 'permission-denied',
    });
  });

  it('refuses skip until presence exists', () => {
    expect(actOnRoom(table(), 'a', { type: 'skip' }, env)).toEqual({
      ok: false,
      refusal: 'failed-precondition',
    });
  });

  it('refuses an action that changes nothing', () => {
    const room = table();
    if (room.state === null) throw new Error('no match');
    const choosing = {
      ...room,
      state: {
        ...room.state,
        stage: 4,
        players: room.state.players.map((p) => ({ ...p, job: null, graduated: null })),
      },
    };

    expect(actOnRoom(choosing, 'a', { type: 'choose', job: 'no-such-job' }, env)).toEqual({
      ok: false,
      refusal: 'failed-precondition',
    });
  });

  it('spins with the randomness it is given', () => {
    const result = actOnRoom(table(), 'a', { type: 'spin' }, env);

    expect(result.ok && result.room?.state?.last?.roll).toBe(4);
  });
});
