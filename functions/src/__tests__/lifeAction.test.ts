import { TURN_SECONDS } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { lobbyWith, playing } from '../../../src/__tests__/support/roomFixtures';
import {
  hosted,
  lifeAction,
  NOW,
  QUIET_ROLL,
  reject,
  resetHarness,
  roomExists,
  run,
  serverDraws,
  stored,
  uidA,
  uidB,
  uidC,
} from './lifeActionHarness';

beforeEach(resetHarness);

describe('lifeAction checks the caller and the sequence', () => {
  it('rejects a caller without auth', async () => {
    const call = lifeAction.run({
      data: { roomId: 'table', expectedSeq: 1, action: { type: 'spin' } },
    } as never);
    await reject(call, 'unauthenticated');
  });

  it('rejects a spin from a uid that does not own the turn', async () => {
    await reject(run(uidB, { type: 'spin' }), 'permission-denied');
  });

  it('ignores a client-supplied roll and draws its own', async () => {
    const r = await run(uidA, { type: 'spin', roll: 6, draw: 0.99 });

    expect(r.state?.last?.roll).toBeGreaterThanOrEqual(1);
    expect(r.state?.last?.roll).toBeLessThanOrEqual(6);
    expect(serverDraws()).toBe(2);
  });

  it('lands on the roll the server drew', async () => {
    const r = await run(uidA, { type: 'spin' }, { rolls: [QUIET_ROLL] });

    expect(r.state?.last?.roll).toBe(QUIET_ROLL);
    expect(r.state?.players[0].position).toBe(QUIET_ROLL);
  });

  it('rejects a stale expectedSeq', async () => {
    await reject(run(uidA, { type: 'spin' }, { expectedSeq: 0 }), 'aborted');
  });

  it('counts the sequence up and stamps the change', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW + 500);

    const r = await run(uidA, { type: 'spin' });

    expect(r.seq).toBe(2);
    expect(r.version).toBe(2);
    expect(r.updatedAt).toBe(NOW + 500);
  });

  it('rejects a spin from a nonmember even on their own seat', async () => {
    const room = hosted(playing([0, uidC], [1, uidB]), { members: [uidB], hostUid: uidB });

    await reject(run(uidC, { type: 'spin' }, { room }), 'permission-denied');
  });

  it.each([
    ['no room id', { expectedSeq: 0, action: { type: 'spin' } }, 'invalid room'],
    [
      'a path as room id',
      { roomId: 'a/b', expectedSeq: 0, action: { type: 'spin' } },
      'invalid room',
    ],
    ['no sequence', { roomId: 'table', action: { type: 'spin' } }, 'invalid sequence'],
    [
      'an unknown action',
      { roomId: 'table', expectedSeq: 1, action: { type: 'win' } },
      'invalid action',
    ],
  ])('rejects %s', async (_label, data, message) => {
    await expect(lifeAction.run({ data, auth: { uid: uidA } } as never)).rejects.toMatchObject({
      code: 'invalid-argument',
      message,
    });
  });
});

describe('creating, joining and leaving a room', () => {
  it('creates a room that does not exist yet, with the caller as host', async () => {
    const r = await run(uidA, { type: 'create' }, { room: null, expectedSeq: 0 });

    expect(r).toMatchObject({ hostUid: uidA, members: [uidA], phase: 'lobby', seq: 1 });
    expect('code' in r && r.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('rejects create on an existing room', async () => {
    await reject(run(uidB, { type: 'create' }, { expectedSeq: 1 }), 'already-exists');
  });

  it('rejects create with a sequence other than zero', async () => {
    await reject(run(uidA, { type: 'create' }, { room: null, expectedSeq: 3 }), 'aborted');
  });

  it('rejects any other action on a room that does not exist', async () => {
    await reject(run(uidA, { type: 'spin' }, { room: null, expectedSeq: 0 }), 'not-found');
  });

  const lobby = () => hosted(lobbyWith([0, uidA, 'あか']), { members: [uidA] });

  it('lets a nonmember join a free seat in the lobby', async () => {
    const r = await run(
      uidC,
      { type: 'join', code: 'ABC234', seat: 2, name: 'あお' },
      { room: lobby() },
    );

    expect(r).toMatchObject({ members: [uidA, uidC] });
    expect('seats' in r && r.seats[2]).toBe(uidC);
    expect('names' in r && r.names[2]).toBe('あお');
  });

  it('lets a member move to another free seat without joining twice', async () => {
    const r = await run(
      uidA,
      { type: 'join', code: 'ABC234', seat: 3, name: 'あか' },
      { room: lobby() },
    );

    expect(r).toMatchObject({ members: [uidA] });
    expect('seats' in r && r.seats).toEqual([null, null, null, uidA]);
  });

  it.each([
    ['a taken seat', { seat: 0 }, 'failed-precondition'],
    ['a seat that does not exist', { seat: 4 }, 'invalid-argument'],
    ['the wrong code', { code: 'ZZZZZZ' }, 'permission-denied'],
    ['an empty name', { name: ' ' }, 'invalid-argument'],
  ])('rejects joining with %s', async (_label, over, code) => {
    const action = { type: 'join', code: 'ABC234', seat: 2, name: 'あお', ...over };
    await reject(run(uidC, action, { room: lobby() }), code);
  });

  it('rejects join once the match has started', async () => {
    await reject(
      run(uidC, { type: 'join', code: 'ABC234', seat: 3, name: 'あお' }),
      'failed-precondition',
    );
  });

  it('frees the seat of a member who leaves the lobby', async () => {
    const room = hosted(lobbyWith([0, uidA], [1, uidB]), { members: [uidA, uidB] });

    const r = await run(uidB, { type: 'leave' }, { room });

    expect(r).toMatchObject({ members: [uidA] });
    expect('seats' in r && r.seats[1]).toBeNull();
  });

  it('hands the host to the earliest remaining member when the host leaves', async () => {
    const r = await run(uidA, { type: 'leave' });

    expect(r).toMatchObject({ hostUid: uidB, members: [uidB] });
    await expect(run(uidB, { type: 'reset' })).resolves.toBeDefined();
  });

  it('deletes the room when its last member leaves', async () => {
    const room = hosted(lobbyWith([0, uidA]), { members: [uidA] });

    await run(uidA, { type: 'leave' }, { room });

    expect(roomExists()).toBe(false);
  });

  it('rejects leave from a nonmember', async () => {
    await reject(run(uidC, { type: 'leave' }), 'permission-denied');
  });

  it('lets a member start a lobby with a claimed seat', async () => {
    const room = hosted(lobbyWith([0, uidA], [1, uidB]), { members: [uidA, uidB] });

    const r = await run(uidB, { type: 'start' }, { room });

    expect(r).toMatchObject({ phase: 'playing', owners: [uidA, uidB] });
  });

  it('stores the first turn deadline with the started match', async () => {
    const room = hosted(lobbyWith([0, uidA], [1, uidB]), { members: [uidA, uidB] });

    await run(uidB, { type: 'start' }, { room });

    expect(stored().turnDeadline).toBe(NOW + TURN_SECONDS * 1000);
  });
});

describe('seats of players who left', () => {
  it("frees a departed player's seat on reset, and a new start leaves them out", async () => {
    const room = hosted(lobbyWith([0, uidA, 'あか'], [1, uidB, 'あお']), { members: [uidA, uidB] });
    await run(uidA, { type: 'start' }, { room });
    await run(uidB, { type: 'leave' });

    const reset = await run(uidA, { type: 'reset' });
    expect('seats' in reset && reset.seats.slice(0, 2)).toEqual([uidA, null]);
    expect('names' in reset && reset.names[1]).toBeNull();

    await run(uidC, { type: 'join', code: 'ABC234', seat: 1, name: 'みどり' });
    const started = await run(uidA, { type: 'start' });
    expect('owners' in started && started.owners).toEqual([uidA, uidC]);
  });

  it('starts without a seat whose holder is no longer a member', async () => {
    const room = hosted(lobbyWith([0, uidA], [1, uidB]), { members: [uidA] });

    const started = await run(uidA, { type: 'start' }, { room });

    expect('owners' in started && started.owners).toEqual([uidA]);
  });
});
