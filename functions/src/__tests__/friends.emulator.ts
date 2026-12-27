import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  callAs,
  clearFirestore,
  connectFunctions,
  ownerGet,
  ownerPatchInteger,
  signIn,
} from './emulatorClient';

beforeAll(connectFunctions);
beforeEach(clearFirestore);

type Player = { uid: string; token: string; code: string };

async function playerNamed(name: string): Promise<Player> {
  const { uid, token } = await signIn();
  const { status, body } = await callAs(token, 'ensureProfile', { name });
  expect(status).toBe(200);
  return { uid, token, code: body.result.friendCode };
}

describe('friends over the callable protocol', () => {
  let me: Player;
  let you: Player;

  beforeEach(async () => {
    me = await playerNamed('わたし');
    you = await playerNamed('あなた');
  });

  it('gives each player a distinct eight-character code', () => {
    expect(me.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(you.code).not.toBe(me.code);
  });

  it('refuses a caller without auth', async () => {
    const { status, body } = await callAs(null, 'addFriend', { code: you.code });

    expect(status).toBe(401);
    expect(body.error.status).toBe('UNAUTHENTICATED');
  });

  it('rejects adding yourself', async () => {
    const { body } = await callAs(me.token, 'addFriend', { code: me.code });

    expect(body.error).toEqual({ message: 'cannot add yourself', status: 'FAILED_PRECONDITION' });
  });

  it('makes both sides list each other once a request is accepted', async () => {
    expect((await callAs(me.token, 'addFriend', { code: you.code })).body.result).toEqual({
      status: 'requested',
    });
    expect((await callAs(me.token, 'addFriend', { code: you.code })).body.result).toEqual({
      status: 'requested',
    });

    const accepted = await callAs(you.token, 'respondFriend', { from: me.uid, accept: true });

    expect(accepted.body).toEqual({ result: { status: 'friends' } });
    expect((await ownerGet(`users/${me.uid}/friends/${you.uid}`)).status).toBe(200);
    expect((await ownerGet(`users/${you.uid}/friends/${me.uid}`)).status).toBe(200);
    expect((await ownerGet(`users/${you.uid}/requests/${me.uid}`)).status).toBe(404);
  });

  it('rejects the fifty-first friend', async () => {
    await callAs(me.token, 'addFriend', { code: you.code });
    await ownerPatchInteger(`users/${you.uid}`, 'friendCount', 50);

    const { body } = await callAs(you.token, 'respondFriend', { from: me.uid, accept: true });

    expect(body.error).toEqual({ message: 'too many friends', status: 'RESOURCE_EXHAUSTED' });
    expect((await ownerGet(`users/${you.uid}/friends/${me.uid}`)).status).toBe(404);
  });

  it('removes a friendship from both sides', async () => {
    await callAs(me.token, 'addFriend', { code: you.code });
    await callAs(you.token, 'respondFriend', { from: me.uid, accept: true });

    const removed = await callAs(me.token, 'removeFriend', { uid: you.uid });

    expect(removed.body.result).toEqual({ status: 'removed' });
    expect((await ownerGet(`users/${you.uid}/friends/${me.uid}`)).status).toBe(404);
    expect((await ownerGet(`users/${you.uid}`)).body.fields.friendCount).toEqual({
      integerValue: '0',
    });
  });
});
