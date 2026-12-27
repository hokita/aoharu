import { applySpin, authorize, JOBS, STALE_ROOM_MS } from '@aoharu/life-core';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  EVENT_ROLL,
  NOW,
  reject,
  resetHarness,
  run,
  stored,
  table,
  uidA,
  uidB,
  uidC,
} from './lifeActionHarness';

beforeEach(resetHarness);

describe('resetting a room', () => {
  it('only the host may reset', async () => {
    await reject(run(uidB, { type: 'reset' }), 'permission-denied');
  });

  it('keeps the group, seats and code and returns to the lobby', async () => {
    const r = await run(uidA, { type: 'reset' });

    expect(r).toMatchObject({
      phase: 'lobby',
      state: null,
      code: 'ABC234',
      hostUid: uidA,
      members: [uidA, uidB],
      turnDeadline: null,
      seq: 2,
    });
    expect('seats' in r && r.seats.slice(0, 2)).toEqual([uidA, uidB]);
  });

  it('lets anyone signed in reset a room nobody has touched for ten minutes', async () => {
    const room = { ...table(), updatedAt: NOW - STALE_ROOM_MS - 1 };

    const r = await run(uidC, { type: 'reset' }, { room });

    expect(r).toMatchObject({ phase: 'lobby', hostUid: uidC, members: [uidC], code: 'ABC234' });
    expect('seats' in r && r.seats).toEqual([null, null, null, null]);
  });

  it('lets anyone signed in reset a finished match straight away', async () => {
    const room = table();
    if (room.state === null) throw new Error('no match');
    const finished = { ...room, state: { ...room.state, finished: true } };

    const r = await run(uidC, { type: 'reset' }, { room: finished });

    expect(r).toMatchObject({ phase: 'lobby', hostUid: uidC, members: [uidC] });
  });

  it('still refuses a non-host reset just before the room goes stale', async () => {
    const room = { ...table(), updatedAt: NOW - STALE_ROOM_MS };

    await reject(run(uidC, { type: 'reset' }, { room }), 'permission-denied');
  });
});

describe('a pending reveal blocks everyone but the roller', () => {
  it('lets the roller advance both reveal steps after an event spin', async () => {
    const r = await run(uidA, { type: 'spin' }, { rolls: [EVENT_ROLL] });
    expect(r.state?.turn).toBe(1);
    expect(r.state?.last?.step).toBe(0);

    await expect(run(uidA, { type: 'advance' })).resolves.toMatchObject({ seq: 3 });
    await expect(run(uidA, { type: 'advance' })).resolves.toMatchObject({ seq: 4 });
  });

  it("rejects the next player advancing the roller's reveal", async () => {
    await run(uidA, { type: 'spin' }, { rolls: [EVENT_ROLL] });

    await reject(run(uidB, { type: 'advance' }), 'permission-denied');
  });

  it('rejects the next player spinning while the reveal is pending, then lets them', async () => {
    await run(uidA, { type: 'spin' }, { rolls: [EVENT_ROLL] });
    await reject(run(uidB, { type: 'spin' }), 'permission-denied');

    await run(uidA, { type: 'advance' });
    await run(uidA, { type: 'advance' });
    await expect(run(uidB, { type: 'spin' })).resolves.toBeDefined();
  });

  it.each([['spin'], ['rest'], ['buy'], ['play'], ['skip']])(
    'rejects %s from any player while a reveal is pending',
    async (type) => {
      await run(uidA, { type: 'spin' }, { rolls: [EVENT_ROLL] });
      const action = type === 'play' ? { type, card: 'x' } : { type };
      for (const uid of [uidA, uidB]) {
        await expect(run(uid, action)).rejects.toMatchObject({
          code: expect.stringMatching(/permission-denied|failed-precondition/),
        });
      }
    },
  );

  it('answers skip with failed-precondition until presence exists', async () => {
    await reject(run(uidA, { type: 'skip' }), 'failed-precondition');
  });
});

describe('authorize guards choose and exam behind the reveal too', () => {
  const pending = (stage: number): HostedRoom => {
    const room = table();
    const spun = applySpin(room, { type: 'spin', roll: EVENT_ROLL, draw: 0 });
    if (spun.state === null) throw new Error('no match');
    return {
      ...room,
      state: {
        ...spun.state,
        stage,
        turn: 1,
        players: spun.state.players.map((p) => ({ ...p, job: null, graduated: null })),
      },
    };
  };

  it('refuses a job choice while the reveal is pending, and allows it once revealed', () => {
    const room = pending(4);
    const choose = { type: 'choose', job: JOBS[0].id } as const;
    expect(authorize(room, uidB, choose, NOW)).toBe('permission-denied');

    const revealed = { ...room, state: room.state && { ...room.state, last: null } };
    expect(authorize(revealed, uidB, choose, NOW)).toBeNull();
  });

  it('refuses an exam while the reveal is pending', () => {
    expect(authorize(pending(3), uidB, { type: 'exam' }, NOW)).toBe('permission-denied');
  });
});

describe('an action the rules ignore', () => {
  it('is refused and leaves the room as it was', async () => {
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

    await reject(
      run(uidA, { type: 'choose', job: 'no-such-job' }, { room: choosing }),
      'failed-precondition',
    );
    expect(stored().version).toBe(1);
  });
});
