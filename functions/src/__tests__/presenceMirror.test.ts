import { beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryFirestore } from './memoryFirestore';

const store = vi.hoisted(() => ({ current: null as ReturnType<typeof memoryFirestore> | null }));
const rtdb = vi.hoisted(() => ({ status: new Map<string, unknown>(), reads: [] as string[] }));

vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => store.current?.db }));

store.current = memoryFirestore();
const { presenceMirror } = await import('../index');
const { applyObservation, presenceOf } = await import('../presenceMirror');

const docs = () => {
  if (store.current === null) throw new Error('no store');
  return store.current.docs;
};

const root = {
  child: (path: string) => ({
    get: async () => {
      rtdb.reads.push(path);
      return { val: () => rtdb.status.get(path) ?? null };
    },
  }),
};

function fire(uid: string, status: unknown) {
  rtdb.status.set(`status/${uid}`, status);
  const after = { ref: { root } };
  return presenceMirror.run({ params: { uid, connection: 'c1' }, data: { after } } as never);
}

beforeEach(() => {
  docs().clear();
  rtdb.status.clear();
  rtdb.reads = [];
});

describe('presenceOf', () => {
  it('is offline with no connections and online with any', () => {
    expect(presenceOf(null)).toBe('offline');
    expect(presenceOf({})).toBe('offline');
    expect(presenceOf({ a: true })).toBe('online');
    expect(presenceOf({ a: true, b: true })).toBe('online');
  });
});

describe('applyObservation', () => {
  it('keeps the newer observation and drops an older or equal one', () => {
    expect(applyObservation(undefined, { state: 'online', seq: 1 })).toEqual({
      state: 'online',
      seq: 1,
    });
    expect(applyObservation({ state: 'online', seq: 3 }, { state: 'offline', seq: 4 })).toEqual({
      state: 'offline',
      seq: 4,
    });
    expect(applyObservation({ state: 'online', seq: 3 }, { state: 'offline', seq: 2 })).toBeNull();
    expect(applyObservation({ state: 'online', seq: 3 }, { state: 'offline', seq: 3 })).toBeNull();
  });
});

describe('presenceMirror', () => {
  it('reads the whole status once and mirrors it to presence/{uid}', async () => {
    await fire('u1', { seq: 1, connections: { c1: true } });

    expect(rtdb.reads).toEqual(['status/u1']);
    expect(docs().get('presence/u1')).toEqual({ state: 'online', seq: 1 });
  });

  it('marks the player offline only when the last connection is gone', async () => {
    await fire('u1', { seq: 1, connections: { c1: true } });
    await fire('u1', { seq: 2, connections: { c1: true, c2: true } });
    await fire('u1', { seq: 3, connections: { c2: true } });
    expect(docs().get('presence/u1')).toEqual({ state: 'online', seq: 3 });

    await fire('u1', { seq: 4 });
    expect(docs().get('presence/u1')).toEqual({ state: 'offline', seq: 4 });
  });

  it('drops a handler that finishes late with an older view', async () => {
    await fire('u1', { seq: 5, connections: { c2: true } });

    await fire('u1', { seq: 4 });

    expect(docs().get('presence/u1')).toEqual({ state: 'online', seq: 5 });
  });

  it('ignores a status without a usable seq', async () => {
    await fire('u1', { connections: { c1: true } });
    await fire('u2', null);

    expect(docs().has('presence/u1')).toBe(false);
    expect(docs().has('presence/u2')).toBe(false);
  });
});
