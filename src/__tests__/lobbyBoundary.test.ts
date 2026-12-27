import { createRoom } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LOBBY_IDLE_MS } from '../core/lobbyView';

vi.hoisted(() => vi.stubGlobal('self', {}));

const fake = vi.hoisted(() => {
  const state: {
    signIn: Promise<{ user: { uid: string } }>;
    constraints: unknown[];
    listened: boolean;
    docs: { id: string; data: unknown }[];
    friendIds: string[];
    sent: { name: string; data: unknown }[];
    failure: Error | null;
  } = {
    signIn: Promise.resolve({ user: { uid: 'uid-a' } }),
    constraints: [],
    listened: false,
    docs: [],
    friendIds: [],
    sent: [],
    failure: null,
  };
  return state;
});

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: () => ({}),
  ReCaptchaEnterpriseProvider: class {},
}));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  connectAuthEmulator: () => {},
  signInAnonymously: () => fake.signIn,
}));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  connectFirestoreEmulator: () => {},
  doc: () => ({}),
  getDoc: async () => ({ exists: () => false, data: () => undefined }),
  getDocs: async () => ({ docs: fake.friendIds.map((id) => ({ id })) }),
  getFirestore: () => ({}),
  limit: (count: number) => ({ limit: count }),
  onSnapshot: (_query: unknown, next: (snap: unknown) => void, fail: (error: Error) => void) => {
    fake.listened = true;
    if (fake.failure !== null) {
      fail(fake.failure);
      return () => {};
    }
    next({ docs: fake.docs.map((entry) => ({ id: entry.id, data: () => entry.data })) });
    return () => {};
  },
  orderBy: (field: string, direction: string) => ({ orderBy: field, direction }),
  query: (_collection: unknown, ...constraints: unknown[]) => {
    fake.constraints = constraints;
    return {};
  },
  serverTimestamp: () => ({}),
  setDoc: async () => {},
  where: (field: string, op: string, value: unknown) => ({ where: field, op, value }),
}));
vi.mock('firebase/database', () => ({
  connectDatabaseEmulator: () => {},
  getDatabase: () => ({}),
}));
vi.mock('firebase/functions', () => ({
  connectFunctionsEmulator: () => {},
  getFunctions: () => ({}),
  httpsCallable: (_fns: unknown, name: string) => async (data: unknown) => {
    fake.sent.push({ name, data });
    return { data: { roomId: 'NEW234', seq: 1 } };
  },
}));

const hosted = {
  code: 'ABC234',
  hostUid: 'uid-h',
  members: ['uid-h'],
  updatedAt: 5000,
  turnDeadline: null,
};

beforeEach(() => {
  vi.resetModules();
  fake.signIn = Promise.resolve({ user: { uid: 'uid-a' } });
  fake.listened = false;
  fake.docs = [];
  fake.sent = [];
  fake.failure = null;
});

describe('watchLobby', () => {
  it('signs in before it listens, because room reads need auth', async () => {
    let finish: (value: { user: { uid: string } }) => void = () => {};
    fake.signIn = new Promise((resolve) => {
      finish = resolve;
    });
    const { watchLobby } = await import('../firebase');

    watchLobby(vi.fn(), vi.fn(), 1_000_000);
    await Promise.resolve();
    expect(fake.listened).toBe(false);

    finish({ user: { uid: 'uid-a' } });
    await vi.waitFor(() => expect(fake.listened).toBe(true));
  });

  it('asks for the twenty most recently active rooms of the last hour', async () => {
    const { watchLobby } = await import('../firebase');

    watchLobby(vi.fn(), vi.fn(), 9_000_000);

    await vi.waitFor(() =>
      expect(fake.constraints).toEqual([
        { where: 'updatedAt', op: '>', value: 9_000_000 - LOBBY_IDLE_MS },
        { orderBy: 'updatedAt', direction: 'desc' },
        { limit: 20 },
      ]),
    );
  });

  it('hands over a summary of each readable room and skips the rest', async () => {
    fake.docs = [
      { id: 'ABC234', data: { ...createRoom(), ...hosted, version: 2 } },
      { id: 'BROKEN', data: { phase: 'nope' } },
    ];
    const { watchLobby } = await import('../firebase');
    const onRooms = vi.fn();

    watchLobby(onRooms, vi.fn(), 9_000_000);

    await vi.waitFor(() =>
      expect(onRooms).toHaveBeenCalledWith([
        { id: 'ABC234', phase: 'lobby', members: ['uid-h'], freeSeats: 4, updatedAt: 5000 },
      ]),
    );
  });

  it('reports a listener failure, such as a missing index, instead of an empty list', async () => {
    fake.failure = new Error('failed-precondition: the query requires an index');
    const { watchLobby } = await import('../firebase');
    const onRooms = vi.fn();
    const onError = vi.fn();

    watchLobby(onRooms, onError, 9_000_000);

    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(fake.failure));
    expect(onRooms).not.toHaveBeenCalled();
  });

  it('reports a failed sign-in the same way', async () => {
    fake.signIn = Promise.reject(new Error('auth/network-request-failed'));
    const { watchLobby } = await import('../firebase');
    const onError = vi.fn();

    watchLobby(vi.fn(), onError, 9_000_000);

    await vi.waitFor(() => expect(onError).toHaveBeenCalled());
    expect(fake.listened).toBe(false);
  });
});

describe('rooms by id', () => {
  it('creates a room through lifeAction and returns the id the server drew', async () => {
    const { createRoomOnline } = await import('../firebase');

    expect(await createRoomOnline()).toBe('NEW234');
    expect(fake.sent).toEqual([{ name: 'lifeAction', data: { action: { type: 'create' } } }]);
  });

  it("sends a room's moves with that room's id", async () => {
    const { roomBackendFor } = await import('../firebase');

    await roomBackendFor('ABC234').commit({ type: 'start' }, 4);

    expect(fake.sent).toEqual([
      { name: 'lifeAction', data: { roomId: 'ABC234', expectedSeq: 4, action: { type: 'start' } } },
    ]);
  });

  it("reads the player's friends as a set of uids", async () => {
    fake.friendIds = ['pal-1', 'pal-2'];
    const { fetchFriendUids } = await import('../firebase');

    expect(await fetchFriendUids()).toEqual(new Set(['pal-1', 'pal-2']));
  });
});
