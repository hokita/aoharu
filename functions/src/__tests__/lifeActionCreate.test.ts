import { beforeEach, describe, expect, it } from 'vitest';

import {
  callLifeAction,
  NOW,
  queueCodes,
  reject,
  resetHarness,
  seedRoom,
  storedAt,
  table,
  uidA,
} from './lifeActionHarness';

beforeEach(resetHarness);

const create = (data: Record<string, unknown> = {}) =>
  callLifeAction(uidA, { action: { type: 'create' }, ...data });

describe('creating a room', () => {
  it('opens it at a code the server draws, and returns that code as its id', async () => {
    const { roomId, seq } = await create();

    expect(roomId).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(seq).toBe(1);
    expect(storedAt(roomId)).toMatchObject({
      code: roomId,
      hostUid: uidA,
      members: [uidA],
      phase: 'lobby',
      version: 1,
      updatedAt: NOW,
    });
  });

  it('draws again when the code is already a room', async () => {
    const taken = { ...table(), code: 'TAKEN2' };
    seedRoom('TAKEN2', taken);
    queueCodes('TAKEN2', 'FRESH3');

    const { roomId } = await create();

    expect(roomId).toBe('FRESH3');
    expect(storedAt('TAKEN2')).toEqual(taken);
  });

  it('gives up after five codes in a row are taken', async () => {
    for (const code of ['AAAAA2', 'AAAAA3', 'AAAAA4', 'AAAAA5', 'AAAAA6']) seedRoom(code, table());
    queueCodes('AAAAA2', 'AAAAA3', 'AAAAA4', 'AAAAA5', 'AAAAA6');

    await reject(create(), 'resource-exhausted');
  });

  it('refuses a create that names its own room', async () => {
    await reject(create({ roomId: 'MINE22', expectedSeq: 0 }), 'invalid-argument');
  });
});
