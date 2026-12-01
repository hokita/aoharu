import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Entry } from '../core';

const NOW = 1_700_000_000_000;

const admin = vi.hoisted(() => {
  const state: { stored: { entries: unknown[] } | undefined } = { stored: undefined };
  const tx = {
    get: vi.fn(async (_ref: { path: string }) => ({ data: () => state.stored })),
    set: vi.fn(),
  };
  const runTransaction = vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  const db = {
    collection: (name: string) => ({ doc: (id: string) => ({ path: `${name}/${id}` }) }),
    runTransaction,
  };
  return {
    state,
    tx,
    runTransaction,
    initializeApp: vi.fn(),
    getFirestore: vi.fn(() => db),
  };
});

vi.mock('firebase-admin/app', () => ({ initializeApp: admin.initializeApp }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: admin.getFirestore }));

const { submitScore } = await import('../index');

const run = (data: unknown) => submitScore.run({ data } as never);

const entry = (name: string, score: number, at = 0): Entry => ({ name, score, at });

describe('submitScore', () => {
  beforeEach(() => {
    admin.state.stored = undefined;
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

  it.each([
    [{ gameKey: 'cat', score: 3, name: 'a' }, 'unknown game'],
    [{ gameKey: 'bird', score: 0, name: 'a' }, 'invalid score'],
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

  it('creates the board when the document does not exist', async () => {
    const result = await run({ gameKey: 'bird', score: 3, name: ' とり ' });

    expect(result).toEqual({ qualified: true, entries: [entry('とり', 3, NOW)] });
    expect(admin.tx.get).toHaveBeenCalledWith({ path: 'leaderboards/bird' });
    expect(admin.tx.set).toHaveBeenCalledTimes(1);
    expect(admin.tx.set).toHaveBeenCalledWith(
      { path: 'leaderboards/bird' },
      { entries: [entry('とり', 3, NOW)] },
    );
  });

  it('does not write when the score does not reach the top five', async () => {
    const board = [50, 40, 30, 20, 10].map((s, i) => entry(`p${i}`, s));
    admin.state.stored = { entries: board };

    const result = await run({ gameKey: 'bird', score: 5, name: 'late' });

    expect(result).toEqual({ qualified: false, entries: board });
    expect(admin.tx.set).not.toHaveBeenCalled();
  });
});
