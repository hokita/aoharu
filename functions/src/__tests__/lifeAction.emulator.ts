import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { callAs, clearFirestore, connectFunctions, ownerGet, signIn } from './emulatorClient';

beforeAll(connectFunctions);
beforeEach(clearFirestore);

type Player = { uid: string; token: string };

let seq = 0;
let roomId = '';

async function create(player: Player) {
  const res = await callAs(player.token, 'lifeAction', { action: { type: 'create' } });
  if (res.status === 200) ({ roomId, seq } = res.body.result);
  return res;
}

async function act(player: Player, action: Record<string, unknown>) {
  const res = await callAs(player.token, 'lifeAction', { roomId, expectedSeq: seq, action });
  if (res.status === 200) seq = res.body.result.seq;
  return res;
}

async function storedRoom() {
  const { status, body } = await ownerGet(`rooms/${roomId}`);
  return { status, fields: body.fields };
}

describe('lifeAction over the callable protocol', () => {
  let host: Player;
  let guest: Player;

  beforeEach(async () => {
    seq = 0;
    roomId = '';
    host = await signIn();
    guest = await signIn();
  });

  it('refuses a caller without auth', async () => {
    const res = await callAs(null, 'lifeAction', { action: { type: 'create' } });

    expect(res.status).toBe(401);
  });

  it('plays a room from creation through a full turn to a reset', async () => {
    expect((await create(host)).status).toBe(200);
    const code = (await storedRoom()).fields.code.stringValue;
    expect(code).toBe(roomId);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    expect((await act(host, { type: 'join', code, seat: 0, name: 'あか' })).status).toBe(200);
    expect((await act(guest, { type: 'join', code, seat: 1, name: 'あお' })).status).toBe(200);
    expect((await act(guest, { type: 'start' })).status).toBe(200);

    const wrongTurn = await act(guest, { type: 'spin' });
    expect(wrongTurn.body.error.status).toBe('PERMISSION_DENIED');

    expect((await act(host, { type: 'spin', roll: 6 })).status).toBe(200);
    const afterSpin = await storedRoom();
    const roll = Number(
      afterSpin.fields.state.mapValue.fields.last.mapValue.fields.roll.integerValue,
    );
    expect(roll).toBeGreaterThanOrEqual(1);
    expect(roll).toBeLessThanOrEqual(6);

    const step = Number(
      afterSpin.fields.state.mapValue.fields.last.mapValue.fields.step.integerValue,
    );
    for (let pending = step; pending < 2; pending++) {
      expect((await act(host, { type: 'advance' })).status).toBe(200);
    }

    const stale = await callAs(host.token, 'lifeAction', {
      roomId,
      expectedSeq: 1,
      action: { type: 'reset' },
    });
    expect(stale.body.error.status).toBe('ABORTED');

    expect((await act(guest, { type: 'reset' })).body.error.status).toBe('PERMISSION_DENIED');
    expect((await act(host, { type: 'reset' })).status).toBe(200);
    const reset = await storedRoom();
    expect(reset.fields.phase.stringValue).toBe('lobby');
    expect(Number(reset.fields.version.integerValue)).toBe(seq);
  });

  it('gives every created room its own code', async () => {
    await create(host);
    const first = roomId;

    await create(guest);

    expect(roomId).not.toBe(first);
    expect((await storedRoom()).fields.hostUid.stringValue).toBe(guest.uid);
  });

  it('refuses a create that names the room it wants', async () => {
    const res = await callAs(host.token, 'lifeAction', {
      roomId: 'TAKEN2',
      expectedSeq: 0,
      action: { type: 'create' },
    });

    expect(res.body.error.status).toBe('INVALID_ARGUMENT');
  });

  it('deletes the room when its last member leaves', async () => {
    await create(host);

    expect((await act(host, { type: 'leave' })).status).toBe(200);

    expect((await storedRoom()).status).toBe(404);
  });
});
