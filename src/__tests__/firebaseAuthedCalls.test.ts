import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('self', {}));

const order = vi.hoisted(() => [] as string[]);
const snapshots = vi.hoisted(() => [] as unknown[]);
const responses: Record<string, unknown> = {
  submitScore: { qualified: false, entries: [], best: 12 },
  startRun: { runId: 'run-1' },
  ensureProfile: { friendCode: 'ABCDEFGH' },
  addFriend: { status: 'requested' },
  respondFriend: { status: 'friends' },
  removeFriend: { status: 'removed' },
};
const callable = vi.hoisted(() =>
  vi.fn(async (name: string, _data: unknown) => {
    order.push(name);
    return { data: responses[name] };
  }),
);

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: () => ({}),
  ReCaptchaEnterpriseProvider: class {},
}));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  connectAuthEmulator: () => {},
  signInAnonymously: async () => {
    order.push('signIn');
    return { user: { uid: 'uid-bird' } };
  },
}));
vi.mock('firebase/firestore', () => ({
  collection: () => ({}),
  connectFirestoreEmulator: () => {},
  doc: () => ({}),
  getDoc: async () => ({ data: () => undefined }),
  getFirestore: () => ({}),
  onSnapshot: (_target: unknown, onNext: unknown) => {
    order.push('subscribe');
    snapshots.push(onNext);
    return () => {};
  },
  runTransaction: async () => true,
  serverTimestamp: () => ({}),
  setDoc: async () => {},
}));
vi.mock('firebase/database', () => ({
  connectDatabaseEmulator: () => {},
  getDatabase: () => ({}),
}));
vi.mock('firebase/functions', () => ({
  connectFunctionsEmulator: () => {},
  getFunctions: () => ({}),
  httpsCallable: (_fns: unknown, name: string) => (data: unknown) => callable(name, data),
}));

const freshModule = () => import('../firebase');

beforeEach(() => {
  vi.resetModules();
  order.length = 0;
  snapshots.length = 0;
  callable.mockClear();
});

describe('callables for a visitor who only plays Bird', () => {
  it('signs in anonymously before submitScore runs, sending the run id', async () => {
    const { submitScoreOnline } = await freshModule();

    const result = await submitScoreOnline('bird', 12, 'あお', 'run-1');

    expect(order).toEqual(['signIn', 'submitScore']);
    expect(callable).toHaveBeenCalledWith('submitScore', {
      gameKey: 'bird',
      score: 12,
      name: 'あお',
      runId: 'run-1',
    });
    expect(result).toEqual({ qualified: false, entries: [], best: 12 });
  });

  it('signs in anonymously before startRun runs, then returns who started which run', async () => {
    const { startRunOnline } = await freshModule();

    expect(await startRunOnline('snow')).toEqual({ uid: 'uid-bird', runId: 'run-1' });
    expect(order).toEqual(['signIn', 'startRun']);
    expect(callable).toHaveBeenCalledWith('startRun', { gameKey: 'snow' });
  });

  it('signs in anonymously before addFriend runs', async () => {
    const { addFriendOnline } = await freshModule();

    expect(await addFriendOnline('ABCDEFGH')).toBe('requested');
    expect(order).toEqual(['signIn', 'addFriend']);
    expect(callable).toHaveBeenCalledWith('addFriend', { code: 'ABCDEFGH' });
  });

  it('sends the profile, answers and removals to their callables', async () => {
    const { ensureProfileOnline, removeFriendOnline, respondFriendOnline } = await freshModule();

    expect(await ensureProfileOnline('あお', 'legacy-1')).toBe('ABCDEFGH');
    expect(await respondFriendOnline('u2', true)).toBe('friends');
    expect(await removeFriendOnline('u2')).toBe('removed');
    expect(callable.mock.calls).toEqual([
      ['ensureProfile', { name: 'あお', legacyClientId: 'legacy-1' }],
      ['respondFriend', { from: 'u2', accept: true }],
      ['removeFriend', { uid: 'u2' }],
    ]);
  });

  it('leaves the legacy client id out when there is none', async () => {
    const { ensureProfileOnline } = await freshModule();

    await ensureProfileOnline('あお', null);

    expect(callable).toHaveBeenCalledWith('ensureProfile', { name: 'あお' });
  });
});

describe('watchFriends', () => {
  it('signs in before it subscribes to the friend list and the requests', async () => {
    const { watchFriends } = await freshModule();

    watchFriends(
      () => {},
      () => {},
    );
    await vi.waitFor(() => expect(order).toContain('subscribe'));

    expect(order[0]).toBe('signIn');
    expect(order.filter((step) => step === 'subscribe')).toHaveLength(2);
  });

  it('subscribes to nothing once stopped before sign-in finishes', async () => {
    const { watchFriends } = await freshModule();

    const stop = watchFriends(
      () => {},
      () => {},
    );
    stop();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(order).not.toContain('subscribe');
  });
});
