import {
  applySpin,
  type HostedRoom,
  JOBS,
  parseHostedRoom,
  type Room,
  STAGES,
  STALE_ROOM_MS,
} from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { lobbyWith, playing } from '../../../src/__tests__/support/roomFixtures';
import { memoryFirestore } from './memoryFirestore';

const store = vi.hoisted(() => {
  const holder: { current: ReturnType<typeof memoryFirestore> | null } = { current: null };
  return holder;
});
const draws = vi.hoisted(() => {
  const queue: number[] = [];
  return { queue, used: 0 };
});

vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => store.current?.db }));
vi.mock('../random', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../random')>()),
  randomFraction: () => {
    draws.used += 1;
    return draws.queue.shift() ?? 0.5;
  },
}));

store.current = memoryFirestore();
const { lifeAction } = await import('../index');
const { authorize } = await import('../lifeAction');

const NOW = 1_700_000_000_000;
const PATH = 'rooms/table';
const [uidA, uidB, uidC] = ['uidA', 'uidB', 'uidC'];
const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);
const QUIET_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier === null);
const rollDraw = (roll: number) => (roll - 1) / 6 + 0.01;

const docs = () => {
  if (store.current === null) throw new Error('no store');
  return store.current.docs;
};

function hosted(room: Room, over: Partial<HostedRoom> = {}): HostedRoom {
  const members = room.seats.filter((uid): uid is string => uid !== null);
  return {
    ...room,
    version: 1,
    code: 'ABC234',
    hostUid: members[0] ?? uidA,
    members,
    updatedAt: NOW,
    turnDeadline: null,
    ...over,
  };
}

const stored = (): HostedRoom => {
  const room = parseHostedRoom(docs().get(PATH));
  if (room === null) throw new Error('no room stored');
  return room;
};

async function run(
  uid: string,
  action: Record<string, unknown>,
  opts: { room?: HostedRoom | null; expectedSeq?: number; rolls?: number[] } = {},
) {
  if (opts.room !== undefined) {
    if (opts.room === null) docs().delete(PATH);
    else docs().set(PATH, opts.room);
  }
  if (opts.rolls !== undefined) draws.queue = opts.rolls.map(rollDraw);
  const current = parseHostedRoom(docs().get(PATH));
  const expectedSeq = opts.expectedSeq ?? current?.version ?? 0;
  const { seq } = await lifeAction.run({
    data: { roomId: 'table', expectedSeq, action },
    auth: { uid },
  } as never);
  return docs().has(PATH) ? { ...stored(), seq } : { seq };
}

const reject = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ code });

const table = () => hosted(playing([0, uidA], [1, uidB]), { members: [uidA, uidB] });

beforeEach(() => {
  docs().clear();
  draws.queue = [];
  draws.used = 0;
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  docs().set(PATH, table());
});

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
    expect(draws.used).toBe(2);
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

    expect(docs().has(PATH)).toBe(false);
  });

  it('rejects leave from a nonmember', async () => {
    await reject(run(uidC, { type: 'leave' }), 'permission-denied');
  });

  it('lets a member start a lobby with a claimed seat', async () => {
    const room = hosted(lobbyWith([0, uidA], [1, uidB]), { members: [uidA, uidB] });

    const r = await run(uidB, { type: 'start' }, { room });

    expect(r).toMatchObject({ phase: 'playing', owners: [uidA, uidB] });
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
