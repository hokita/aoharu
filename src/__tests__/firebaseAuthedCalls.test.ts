import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('self', {}));

const order = vi.hoisted(() => [] as string[]);
const responses: Record<string, unknown> = {
  submitScore: { qualified: false, entries: [], best: 12 },
  startRun: { runId: 'run-1' },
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
  onSnapshot: () => () => {},
  runTransaction: async () => true,
  serverTimestamp: () => ({}),
  setDoc: async () => {},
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

    expect(await startRunOnline()).toEqual({ uid: 'uid-bird', runId: 'run-1' });
    expect(order).toEqual(['signIn', 'startRun']);
  });
});
