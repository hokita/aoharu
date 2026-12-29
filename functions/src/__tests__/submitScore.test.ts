import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type BoardEntry, periodKey } from '../core';

const NOW = 1_700_000_000_000;
const WEEK = periodKey(new Date(NOW));
const BOARD = 'leaderboards/bird';
const ALL_TIME = 'scores/bird_all/entries/u1';
const WEEKLY = `scores/bird_${WEEK}/entries/u1`;
const RUN = 'runs/r1';
const RUN_STARTED = NOW - 10 * 60 * 1000;

const admin = vi.hoisted(() => {
  type Ref = { path: string; collection(name: string): { doc(id: string): Ref } };
  const ref = (path: string): Ref => ({
    path,
    collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
  });
  const docs = new Map<string, unknown>();
  const tx = {
    get: vi.fn(async (at: Ref) => ({ data: () => docs.get(at.path) })),
    set: vi.fn(),
    update: vi.fn(),
  };
  const runTransaction = vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  const create = vi.fn(async () => {});
  const db = {
    collection: (name: string) => ({
      doc: (id?: string) => ({ ...ref(`${name}/${id ?? 'r-new'}`), id: id ?? 'r-new', create }),
    }),
    runTransaction,
  };
  return {
    create,
    docs,
    tx,
    runTransaction,
    initializeApp: vi.fn(),
    getFirestore: vi.fn(() => db),
  };
});

vi.mock('firebase-admin/app', () => ({ initializeApp: admin.initializeApp }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: admin.getFirestore }));

const { startRun, submitScore } = await import('../index');

const asCaller = (uid: string | null) => (uid === null ? {} : { auth: { uid } });

const run = (data: unknown, uid: string | null = 'u1') =>
  submitScore.run({
    data: typeof data === 'object' && data !== null ? { runId: 'r1', ...data } : data,
    ...asCaller(uid),
  } as never);

const written = () =>
  Object.fromEntries(
    admin.tx.set.mock.calls.filter(([at]) => at.path !== RUN).map(([at, data]) => [at.path, data]),
  );

const legacy = (name: string, score: number): BoardEntry => ({ name, score, at: 0 });

describe('submitScore', () => {
  beforeEach(() => {
    admin.docs.clear();
    admin.docs.set(RUN, { uid: 'u1', startedAt: RUN_STARTED, used: false });
    admin.create.mockClear();
    admin.tx.get.mockClear();
    admin.tx.set.mockClear();
    admin.runTransaction.mockClear();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  it('initializes the default app and database with no arguments', () => {
    expect(admin.initializeApp).toHaveBeenCalledTimes(1);
    expect(admin.initializeApp).toHaveBeenCalledWith();
    expect(admin.getFirestore).toHaveBeenCalledTimes(1);
    expect(admin.getFirestore).toHaveBeenCalledWith();
  });

  it('declares asia-northeast1, maxInstances 1 and a callable trigger', () => {
    expect(submitScore.__endpoint).toMatchObject({
      region: ['asia-northeast1'],
      maxInstances: 1,
      callableTrigger: {},
    });
  });

  it('rejects a caller without auth before touching Firestore', async () => {
    await expect(run({ gameKey: 'bird', score: 3, name: 'a' }, null)).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    expect(admin.runTransaction).not.toHaveBeenCalled();
  });

  it.each([
    [{ gameKey: 'cat', score: 3, name: 'a' }, 'unknown game'],
    [{ gameKey: 'bird', score: 0, name: 'a' }, 'invalid score'],
    [{ gameKey: 'bird', score: 1000, name: 'a' }, 'invalid score'],
    [{ gameKey: 'snow', score: 100_000, name: 'a' }, 'invalid score'],
    [{ gameKey: 'bird', score: 3, name: '' }, 'invalid name'],
  ])('rejects %o with invalid-argument "%s" before touching Firestore', async (data, message) => {
    await expect(run(data)).rejects.toMatchObject({ code: 'invalid-argument', message });
    expect(admin.runTransaction).not.toHaveBeenCalled();
  });

  it('rejects a missing request body as an unknown game', async () => {
    await expect(run(undefined)).rejects.toMatchObject({
      code: 'invalid-argument',
      message: 'unknown game',
    });
  });

  it('creates the board and both personal bests on the first score', async () => {
    const result = await run({ gameKey: 'bird', score: 3, name: ' とり ' });

    const top = { uid: 'u1', name: 'とり', score: 3, at: NOW };
    expect(result).toEqual({ qualified: true, entries: [top], best: 3 });
    expect(written()).toEqual({
      [BOARD]: { entries: [top] },
      [ALL_TIME]: { uid: 'u1', name: 'とり', best: 3, at: NOW },
      [WEEKLY]: { uid: 'u1', name: 'とり', best: 3, at: NOW },
    });
  });

  it('records a personal best below the global cutoff without touching the board', async () => {
    const board = [80, 70, 60, 50, 40].map((score, i) => legacy(`p${i}`, score));
    admin.docs.set(BOARD, { entries: board });
    admin.docs.set(ALL_TIME, { uid: 'u1', name: 'とり', best: 10, at: 1 });

    const result = await run({ gameKey: 'bird', score: 25, name: 'とり' });

    expect(result).toEqual({ qualified: false, entries: board, best: 25 });
    expect(written()).toEqual({
      [ALL_TIME]: { uid: 'u1', name: 'とり', best: 25, at: NOW },
      [WEEKLY]: { uid: 'u1', name: 'とり', best: 25, at: NOW },
    });
  });

  it('writes nothing for a run below both stored bests', async () => {
    admin.docs.set(ALL_TIME, { uid: 'u1', name: 'とり', best: 25, at: 1 });
    admin.docs.set(WEEKLY, { uid: 'u1', name: 'とり', best: 25, at: 1 });
    admin.docs.set(BOARD, { entries: [80, 70, 60, 50, 40].map((s, i) => legacy(`p${i}`, s)) });

    const result = await run({ gameKey: 'bird', score: 15, name: 'とり' });

    expect(result).toMatchObject({ qualified: false, best: 25 });
    expect(written()).toEqual({});
  });

  it('starts a new week from this run while the all-time best stays', async () => {
    admin.docs.set(ALL_TIME, { uid: 'u1', name: 'とり', best: 30, at: 1 });

    const result = await run({ gameKey: 'bird', score: 20, name: 'とり' });

    expect(result).toMatchObject({ best: 30 });
    expect(Object.keys(written()).sort()).toEqual([BOARD, WEEKLY]);
    expect(written()[WEEKLY]).toEqual({ uid: 'u1', name: 'とり', best: 20, at: NOW });
  });

  it('marks the run used in the same transaction as the scores', async () => {
    await run({ gameKey: 'bird', score: 3, name: 'とり' });

    expect(admin.tx.update).toHaveBeenCalledWith(expect.objectContaining({ path: RUN }), {
      used: true,
    });
  });

  it('rejects a reused run without writing scores', async () => {
    admin.docs.set(RUN, { uid: 'u1', startedAt: RUN_STARTED, used: true });

    await expect(run({ gameKey: 'bird', score: 3, name: 'とり' })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'run already used',
    });
    expect(admin.tx.set).not.toHaveBeenCalled();
  });

  it('rejects a score too high for the time since the run started', async () => {
    admin.docs.set(RUN, { uid: 'u1', startedAt: NOW - 2000, used: false });

    await expect(run({ gameKey: 'bird', score: 50, name: 'とり' })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'too fast',
    });
    expect(admin.tx.set).not.toHaveBeenCalled();
  });

  it('rejects a submission without a run id before touching Firestore', async () => {
    const call = submitScore.run({
      data: { gameKey: 'bird', score: 3, name: 'とり' },
      ...asCaller('u1'),
    } as never);

    await expect(call).rejects.toMatchObject({ code: 'invalid-argument', message: 'invalid run' });
    expect(admin.runTransaction).not.toHaveBeenCalled();
  });
});

describe('startRun', () => {
  it('rejects a caller without auth', async () => {
    await expect(startRun.run({ data: {} } as never)).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('stores who started the run and when, unused, and returns its id', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);

    const result = await startRun.run({ data: {}, auth: { uid: 'u1' } } as never);

    expect(result).toEqual({ runId: 'r-new' });
    expect(admin.create).toHaveBeenCalledWith({
      uid: 'u1',
      startedAt: NOW,
      used: false,
      gameKey: 'bird',
    });
  });

  it('stores the game the run was started for', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    admin.create.mockClear();

    await startRun.run({ data: { gameKey: 'snow' }, auth: { uid: 'u1' } } as never);

    expect(admin.create).toHaveBeenCalledWith({
      uid: 'u1',
      startedAt: NOW,
      used: false,
      gameKey: 'snow',
    });
  });

  it('rejects a game it does not know', async () => {
    await expect(
      startRun.run({ data: { gameKey: 'chess' }, auth: { uid: 'u1' } } as never),
    ).rejects.toMatchObject({ code: 'invalid-argument', message: 'unknown game' });
  });
});

describe('submitScore for snow', () => {
  beforeEach(() => {
    admin.docs.clear();
    admin.tx.set.mockClear();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  it('writes the snow board and bests and leaves bird alone', async () => {
    admin.docs.set(RUN, { uid: 'u1', startedAt: RUN_STARTED, used: false, gameKey: 'snow' });

    const result = await run({ gameKey: 'snow', score: 1240, name: 'ゆき' });

    const top = { uid: 'u1', name: 'ゆき', score: 1240, at: NOW };
    expect(result).toEqual({ qualified: true, entries: [top], best: 1240 });
    expect(Object.keys(written()).sort()).toEqual([
      'leaderboards/snow',
      `scores/snow_${WEEK}/entries/u1`,
      'scores/snow_all/entries/u1',
    ]);
  });

  it('rejects a snow score on a run started for bird', async () => {
    admin.docs.set(RUN, { uid: 'u1', startedAt: RUN_STARTED, used: false });

    await expect(run({ gameKey: 'snow', score: 1240, name: 'ゆき' })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'wrong game',
    });
    expect(written()).toEqual({});
  });
});
