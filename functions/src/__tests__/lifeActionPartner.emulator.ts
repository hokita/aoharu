import { claimSeat, createRoom, type HostedRoom, type Player, startMatch } from '@aoharu/life-core';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  callAs,
  clearFirestore,
  connectFunctions,
  ownerGet,
  ownerSet,
  signIn,
} from './emulatorClient';

beforeAll(connectFunctions);
beforeEach(clearFirestore);

const ROOM_ID = 'PARTN2';

type Caller = { uid: string; token: string };

function playingRoom(host: Caller, guest: Caller, dress: (player: Player) => object) {
  const room = startMatch(
    claimSeat(claimSeat(createRoom(), 0, host.uid, 'あか'), 1, guest.uid, 'あお'),
  );
  const state = room.state;
  if (state === null) throw new Error('the match did not start');
  const hosted: HostedRoom = {
    ...room,
    version: 1,
    code: ROOM_ID,
    hostUid: host.uid,
    members: [host.uid, guest.uid],
    updatedAt: Date.now(),
    turnDeadline: null,
  };
  return { ...hosted, state: { ...state, players: state.players.map(dress) } };
}

async function spin(caller: Caller) {
  return callAs(caller.token, 'lifeAction', {
    roomId: ROOM_ID,
    expectedSeq: 1,
    action: { type: 'spin' },
  });
}

async function storedPartnerName(seat: number): Promise<unknown> {
  const { body } = await ownerGet(`rooms/${ROOM_ID}`);
  return body.fields.state.mapValue.fields.players.arrayValue.values[seat].mapValue.fields
    .partnerName;
}

function withoutPartnerName({ partnerName: _partnerName, ...rest }: Player) {
  return rest;
}

describe('partner names through Firestore', () => {
  let host: Caller;
  let guest: Caller;

  beforeEach(async () => {
    host = await signIn();
    guest = await signIn();
  });

  it('plays on in a room stored before partner names existed', async () => {
    await ownerSet(`rooms/${ROOM_ID}`, playingRoom(host, guest, withoutPartnerName));

    expect((await spin(host)).status).toBe(200);
  });

  it('keeps a stored partner name through a spin', async () => {
    const married = (player: Player) =>
      player.id === 'p0' ? { ...player, partner: 'married', partnerName: 'みずき' } : player;
    await ownerSet(`rooms/${ROOM_ID}`, playingRoom(host, guest, married));

    expect((await spin(host)).status).toBe(200);
    expect(await storedPartnerName(0)).toEqual({ stringValue: 'みずき' });
  });
});
