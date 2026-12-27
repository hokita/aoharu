import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('self', {}));

const order = vi.hoisted(() => [] as string[]);
const callable = vi.hoisted(() =>
  vi.fn(async () => {
    order.push('callable');
    return { data: { qualified: false, entries: [], best: 12 } };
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
  httpsCallable: () => callable,
}));

const { submitScoreOnline } = await import('../firebase');

describe('submitScoreOnline for a visitor who only plays Bird', () => {
  it('signs in anonymously before the callable runs, then resolves', async () => {
    const result = await submitScoreOnline('bird', 12, 'あお');

    expect(order).toEqual(['signIn', 'callable']);
    expect(callable).toHaveBeenCalledWith({ gameKey: 'bird', score: 12, name: 'あお' });
    expect(result).toEqual({ qualified: false, entries: [], best: 12 });
  });
});
