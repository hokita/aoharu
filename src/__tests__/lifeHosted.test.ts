import {
  applyAdvance,
  applySpin,
  canReset,
  noPendingReveal,
  parseHostedRoom,
  STAGES,
  STALE_ROOM_MS,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

import { playing } from './support/roomFixtures';

const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);

describe('noPendingReveal', () => {
  const table = playing([0, 'a'], [1, 'b']);

  it('holds when no turn has been played', () => {
    expect(noPendingReveal(table)).toBe(true);
  });

  it('fails while an event spin is still revealing, and holds once both steps are done', () => {
    const spun = applySpin(table, { type: 'spin', roll: EVENT_ROLL, draw: 0 });
    expect(spun.state?.last?.step).toBe(0);
    expect(noPendingReveal(spun)).toBe(false);
    expect(noPendingReveal(applyAdvance(spun))).toBe(false);
    expect(noPendingReveal(applyAdvance(applyAdvance(spun)))).toBe(true);
  });
});

describe('parseHostedRoom', () => {
  const stored = {
    ...playing([0, 'a']),
    code: 'ABC234',
    hostUid: 'a',
    members: ['a'],
    updatedAt: 1000,
    turnDeadline: null,
  };

  it('reads a stored hosted room', () => {
    expect(parseHostedRoom(stored)).toMatchObject({
      code: 'ABC234',
      hostUid: 'a',
      members: ['a'],
      updatedAt: 1000,
      turnDeadline: null,
      phase: 'playing',
    });
  });

  it.each([
    ['no host', { ...stored, hostUid: 3 }],
    ['members that are not uids', { ...stored, members: ['a', 7] }],
    ['no code', { ...stored, code: undefined }],
    ['no update time', { ...stored, updatedAt: 'soon' }],
  ])('rejects a document with %s', (_label, data) => {
    expect(parseHostedRoom(data)).toBeNull();
  });

  it('treats a room as stale after ten minutes without a change', () => {
    expect(STALE_ROOM_MS).toBe(10 * 60 * 1000);
  });
});

describe('canReset', () => {
  const room = {
    ...playing([0, 'a'], [1, 'b']),
    code: 'ABC234',
    hostUid: 'a',
    members: ['a', 'b'],
    updatedAt: 1000,
    turnDeadline: null,
  };

  it('lets the host reset at any time', () => {
    expect(canReset(room, 'a', 1000)).toBe(true);
  });

  it('refuses another player until the room has been quiet for over ten minutes', () => {
    expect(canReset(room, 'b', 1000 + STALE_ROOM_MS)).toBe(false);
    expect(canReset(room, 'c', 1000 + STALE_ROOM_MS + 1)).toBe(true);
  });

  it('lets anyone reset a finished match', () => {
    if (room.state === null) throw new Error('no match');
    const finished = { ...room, state: { ...room.state, finished: true } };
    expect(canReset(finished, 'c', 1000)).toBe(true);
  });

  it('refuses a host who has left the room', () => {
    expect(canReset({ ...room, members: ['b'] }, 'a', 1000)).toBe(false);
  });
});
