import { createRoom } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('self', {}));

const stored = vi.hoisted((): { data: unknown } => ({ data: undefined }));
const callable = vi.hoisted(() => {
  const state: { sent: { name: string; data: unknown }[]; failure: Error | null } = {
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
  signInAnonymously: async () => ({ user: { uid: 'uid-a' } }),
}));
vi.mock('firebase/firestore', () => {
  const snapshot = () => ({ exists: () => stored.data !== undefined, data: () => stored.data });
  return {
    collection: () => ({}),
    connectFirestoreEmulator: () => {},
    doc: () => ({}),
    getDoc: async () => snapshot(),
    getFirestore: () => ({}),
    onSnapshot: (_ref: unknown, next: (snap: ReturnType<typeof snapshot>) => void) => {
      next(snapshot());
      return () => {};
    },
    runTransaction: async (
      _db: unknown,
      run: (tx: { get(): unknown; set(): void }) => Promise<boolean>,
    ) => run({ get: async () => snapshot(), set: () => {} }),
    serverTimestamp: () => ({}),
    setDoc: async () => {},
  };
});
vi.mock('firebase/database', () => ({
  connectDatabaseEmulator: () => {},
  getDatabase: () => ({}),
}));
vi.mock('firebase/functions', () => ({
  connectFunctionsEmulator: () => {},
  getFunctions: () => ({}),
  httpsCallable: (_fns: unknown, name: string) => async (data: unknown) => {
    callable.sent.push({ name, data });
    if (callable.failure !== null) throw callable.failure;
    return { data: { seq: 1 } };
  },
}));

beforeEach(() => {
  callable.sent = [];
  callable.failure = null;
});

async function delivered(data: unknown) {
  stored.data = data;
  const roomBackend = (await import('../firebase')).roomBackendFor('table');
  const rooms: unknown[] = [];
  roomBackend.subscribe((room) => rooms.push(room), vi.fn());
  return rooms;
}

describe('the room document, as it arrives', () => {
  const hostedFields = {
    code: 'ABC234',
    hostUid: 'uid-a',
    members: ['uid-a'],
    updatedAt: 1,
    turnDeadline: null,
  };

  it('delivers a hosted room, dropping a malformed match but keeping its version', async () => {
    const data = { ...createRoom(), ...hostedFields, phase: 'playing', state: 'x', version: 7 };

    expect(await delivered(data)).toEqual([
      { ...createRoom(), ...hostedFields, phase: 'playing', state: null, version: 7 },
    ]);
  });

  it('delivers nothing for a room the server never wrote', async () => {
    expect(await delivered({ ...createRoom(), version: 3 })).toEqual([null]);
  });

  it('delivers nothing for a missing document', async () => {
    expect(await delivered(undefined)).toEqual([null]);
  });
});

describe('committing an action', () => {
  it('sends the action to lifeAction for the shared table with the expected sequence', async () => {
    const roomBackend = (await import('../firebase')).roomBackendFor('table');

    expect(await roomBackend.commit({ type: 'spin' }, 3)).toBe(true);
    expect(callable.sent).toEqual([
      { name: 'lifeAction', data: { roomId: 'table', expectedSeq: 3, action: { type: 'spin' } } },
    ]);
  });

  it('reports a stale sequence as a write that did not land', async () => {
    callable.failure = Object.assign(new Error('stale'), { code: 'functions/aborted' });
    const roomBackend = (await import('../firebase')).roomBackendFor('table');

    expect(await roomBackend.commit({ type: 'spin' }, 2)).toBe(false);
  });

  it('passes any other refusal on as an error', async () => {
    callable.failure = Object.assign(new Error('no'), { code: 'functions/permission-denied' });
    const roomBackend = (await import('../firebase')).roomBackendFor('table');

    await expect(roomBackend.commit({ type: 'spin' }, 2)).rejects.toThrow('no');
  });
});

describe('the leaderboard document', () => {
  it('keeps the well-formed entries and drops the rest', async () => {
    stored.data = {
      entries: [
        { name: 'あお', score: 12, at: 1, uid: 'u1' },
        { name: 42, score: 'x', at: 1 },
        { name: 'はる', score: 9, at: 2 },
      ],
    };
    const { fetchTop } = await import('../firebase');

    expect(await fetchTop('bird')).toEqual([
      { name: 'あお', score: 12, at: 1, uid: 'u1' },
      { name: 'はる', score: 9, at: 2 },
    ]);
  });

  it('reads a board that was never written as empty', async () => {
    stored.data = undefined;
    const { fetchTop } = await import('../firebase');

    expect(await fetchTop('bird')).toEqual([]);
  });
});
