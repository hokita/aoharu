import { describe, expect, it, vi } from 'vitest';

import { createRoom } from '../core/life/room';

vi.hoisted(() => vi.stubGlobal('self', {}));

const stored = vi.hoisted((): { data: unknown } => ({ data: undefined }));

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
vi.mock('firebase/functions', () => ({
  connectFunctionsEmulator: () => {},
  getFunctions: () => ({}),
  httpsCallable: () => async () => ({ data: {} }),
}));

async function delivered(data: unknown) {
  stored.data = data;
  const { roomBackend } = await import('../firebase');
  const rooms: unknown[] = [];
  roomBackend.subscribe((room) => rooms.push(room), vi.fn());
  return rooms;
}

describe('the room document, as it arrives', () => {
  it('delivers a malformed playing room with its match dropped, keeping its version', async () => {
    expect(await delivered({ ...createRoom(), phase: 'playing', state: 'x', version: 7 })).toEqual([
      { ...createRoom(), phase: 'playing', state: null, version: 7 },
    ]);
  });

  it('fills in the names a legacy lobby never wrote', async () => {
    const { names: _names, ...legacy } = createRoom();

    expect(await delivered(legacy)).toEqual([createRoom()]);
  });

  it('delivers nothing for a missing document', async () => {
    expect(await delivered(undefined)).toEqual([null]);
  });
});

describe('committing over the room document', () => {
  it('compares against the stored version read through the parser', async () => {
    stored.data = { ...createRoom(), version: 3, names: 'garbage' };
    const { roomBackend } = await import('../firebase');

    expect(await roomBackend.commit(createRoom(), 3)).toBe(true);
    expect(await roomBackend.commit(createRoom(), 2)).toBe(false);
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
