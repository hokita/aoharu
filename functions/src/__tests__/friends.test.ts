import { beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryFirestore } from './memoryFirestore';

const store = vi.hoisted(() => ({ current: null as ReturnType<typeof memoryFirestore> | null }));
const draws = vi.hoisted(() => ({ queue: [] as number[] }));

vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => store.current?.db }));
vi.mock('node:crypto', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:crypto')>();
  return {
    ...real,
    randomInt: (max: number) => draws.queue.shift() ?? real.randomInt(max),
  };
});

store.current = memoryFirestore();
const { addFriend, ensureProfile, removeFriend, respondFriend } = await import('../index');
const { FRIEND_CODE_ALPHABET, MAX_FRIENDS } = await import('../friends');

const NOW = 1_700_000_000_000;
const docs = () => {
  if (store.current === null) throw new Error('no store');
  return store.current.docs;
};
const as = (uid: string | null, data: unknown) => ({
  data,
  ...(uid === null ? {} : { auth: { uid } }),
});
const call = <T>(fn: { run(request: never): T }, uid: string | null, data: unknown) =>
  fn.run(as(uid, data) as never);

async function profileFor(uid: string, name: string): Promise<string> {
  const { friendCode } = await call(ensureProfile, uid, { name });
  return friendCode;
}

async function befriend(a: string, b: string) {
  await call(addFriend, a, { code: docs().get(`users/${b}`)?.friendCode });
  await call(respondFriend, b, { from: a, accept: true });
}

beforeEach(() => {
  store.current?.docs.clear();
  draws.queue = [];
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

describe('ensureProfile', () => {
  it('rejects a caller without auth', async () => {
    await expect(call(ensureProfile, null, { name: 'あお' })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('rejects a name the ranking would reject', async () => {
    await expect(call(ensureProfile, 'u1', { name: ' ' })).rejects.toMatchObject({
      code: 'invalid-argument',
      message: 'invalid name',
    });
  });

  it('creates the profile and an eight-character code without 0, O, 1 or I', async () => {
    const code = await profileFor('u1', 'あお');

    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(FRIEND_CODE_ALPHABET).not.toMatch(/[0O1I]/);
    expect(docs().get('users/u1')).toEqual({
      name: 'あお',
      friendCode: code,
      friendCount: 0,
      createdAt: NOW,
    });
    expect(docs().get(`friendCodes/${code}`)).toEqual({ uid: 'u1' });
  });

  it('records the legacy client id on the first call only', async () => {
    const legacyClientId = '3f2b8c1e-9a4d-4e7f-8b6a-1c2d3e4f5a6b';
    await call(ensureProfile, 'u1', { name: 'あお', legacyClientId });
    await call(ensureProfile, 'u1', {
      name: 'あお',
      legacyClientId: '00000000-0000-4000-8000-000000000000',
    });

    expect(docs().get('users/u1')?.legacyClientId).toBe(legacyClientId);
  });

  it('ignores a legacy client id that is not a UUID', async () => {
    await call(ensureProfile, 'u1', { name: 'あお', legacyClientId: 'x'.repeat(500) });

    expect(docs().get('users/u1')).not.toHaveProperty('legacyClientId');
  });

  it('keeps the code and takes the new name on a later call', async () => {
    const first = await profileFor('u1', 'あお');

    const again = await profileFor('u1', 'みどり');

    expect(again).toBe(first);
    expect(docs().get('users/u1')).toMatchObject({ name: 'みどり', friendCode: first });
  });

  it('draws another code when the first is taken', async () => {
    docs().set('friendCodes/AAAAAAAA', { uid: 'someone' });
    draws.queue = [...Array(8).fill(0), ...Array(8).fill(1)];

    expect(await profileFor('u1', 'あお')).toBe('BBBBBBBB');
  });
});

describe('addFriend', () => {
  beforeEach(async () => {
    await profileFor('me', 'わたし');
    await profileFor('you', 'あなた');
  });

  const yourCode = () => docs().get('users/you')?.friendCode;

  it('rejects adding yourself', async () => {
    const mine = docs().get('users/me')?.friendCode;

    await expect(call(addFriend, 'me', { code: mine })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'cannot add yourself',
    });
  });

  it('rejects an unknown code', async () => {
    await expect(call(addFriend, 'me', { code: 'ZZZZZZZZ' })).rejects.toMatchObject({
      code: 'not-found',
      message: 'unknown code',
    });
  });

  it('rejects a caller without a profile', async () => {
    await expect(call(addFriend, 'stranger', { code: yourCode() })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'no profile',
    });
  });

  it("leaves a request with my name in the other player's inbox, typed in any case", async () => {
    const result = await call(addFriend, 'me', { code: ` ${String(yourCode()).toLowerCase()} ` });

    expect(result).toEqual({ status: 'requested' });
    expect(docs().get('users/you/requests/me')).toEqual({ name: 'わたし', at: NOW });
  });

  it('treats a repeated request as the same request', async () => {
    await call(addFriend, 'me', { code: yourCode() });
    vi.spyOn(Date, 'now').mockReturnValue(NOW + 5000);

    const again = await call(addFriend, 'me', { code: yourCode() });

    expect(again).toEqual({ status: 'requested' });
    expect(docs().get('users/you/requests/me')).toEqual({ name: 'わたし', at: NOW });
  });

  it('sends no request to someone who is already a friend', async () => {
    await befriend('me', 'you');

    const again = await call(addFriend, 'me', { code: yourCode() });

    expect(again).toEqual({ status: 'friends' });
    expect(docs().has('users/you/requests/me')).toBe(false);
  });
});

describe('respondFriend', () => {
  beforeEach(async () => {
    await profileFor('me', 'わたし');
    await profileFor('you', 'あなた');
    await call(addFriend, 'me', { code: docs().get('users/you')?.friendCode });
  });

  it('makes both sides list each other on accept, and clears the request', async () => {
    const result = await call(respondFriend, 'you', { from: 'me', accept: true });

    expect(result).toEqual({ status: 'friends' });
    expect(docs().get('users/you/friends/me')).toEqual({ since: NOW });
    expect(docs().get('users/me/friends/you')).toEqual({ since: NOW });
    expect(docs().has('users/you/requests/me')).toBe(false);
    expect(docs().get('users/me')?.friendCount).toBe(1);
    expect(docs().get('users/you')?.friendCount).toBe(1);
  });

  it('clears a crossing request the other way too', async () => {
    await call(addFriend, 'you', { code: docs().get('users/me')?.friendCode });

    await call(respondFriend, 'you', { from: 'me', accept: true });

    expect(docs().has('users/me/requests/you')).toBe(false);
  });

  it('drops the request on decline and makes no friends', async () => {
    const result = await call(respondFriend, 'you', { from: 'me', accept: false });

    expect(result).toEqual({ status: 'declined' });
    expect(docs().has('users/you/requests/me')).toBe(false);
    expect(docs().has('users/you/friends/me')).toBe(false);
  });

  it('rejects answering a request that does not exist', async () => {
    await expect(call(respondFriend, 'me', { from: 'you', accept: true })).rejects.toMatchObject({
      code: 'not-found',
      message: 'no such request',
    });
  });

  it.each([
    ['the one accepting', 'you'],
    ['the one who asked', 'me'],
  ])("rejects the friend past %s's cap of fifty, keeping the request", async (_label, full) => {
    docs().set(`users/${full}`, { ...docs().get(`users/${full}`), friendCount: MAX_FRIENDS });

    await expect(call(respondFriend, 'you', { from: 'me', accept: true })).rejects.toMatchObject({
      code: 'resource-exhausted',
      message: 'too many friends',
    });
    expect(docs().has('users/you/friends/me')).toBe(false);
    expect(docs().has('users/you/requests/me')).toBe(true);
  });

  it('accepts the fiftieth friend', async () => {
    docs().set('users/you', { ...docs().get('users/you'), friendCount: MAX_FRIENDS - 1 });

    await call(respondFriend, 'you', { from: 'me', accept: true });

    expect(docs().get('users/you')?.friendCount).toBe(MAX_FRIENDS);
  });
});

describe('removeFriend', () => {
  beforeEach(async () => {
    await profileFor('me', 'わたし');
    await profileFor('you', 'あなた');
    await befriend('me', 'you');
  });

  it('removes the friendship from both sides', async () => {
    const result = await call(removeFriend, 'me', { uid: 'you' });

    expect(result).toEqual({ status: 'removed' });
    expect(docs().has('users/me/friends/you')).toBe(false);
    expect(docs().has('users/you/friends/me')).toBe(false);
    expect(docs().get('users/me')?.friendCount).toBe(0);
    expect(docs().get('users/you')?.friendCount).toBe(0);
  });

  it('changes nothing when removing someone who is not a friend', async () => {
    await call(removeFriend, 'me', { uid: 'you' });

    await call(removeFriend, 'me', { uid: 'you' });

    expect(docs().get('users/me')?.friendCount).toBe(0);
  });
});

describe('friend callables check their input', () => {
  it.each([
    ['addFriend', () => call(addFriend, 'me', { code: 42 }), 'invalid code'],
    ['respondFriend', () => call(respondFriend, 'me', { from: '', accept: true }), 'invalid uid'],
    [
      'respondFriend',
      () => call(respondFriend, 'me', { from: 'you', accept: 'yes' }),
      'invalid answer',
    ],
    ['removeFriend', () => call(removeFriend, 'me', { uid: 'a/b' }), 'invalid uid'],
  ])('%s rejects malformed input', async (_name, run, message) => {
    await expect(run()).rejects.toMatchObject({ code: 'invalid-argument', message });
  });
});
