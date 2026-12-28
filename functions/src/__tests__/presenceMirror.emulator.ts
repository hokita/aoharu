import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { clearFirestore, ownerGet, signIn } from './emulatorClient';

const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT;
const namespace = `${project}-default-rtdb`;

type Player = { uid: string; token: string };

async function writeStatus(player: Player, change: Record<string, unknown>) {
  const res = await fetch(`http://${databaseHost}/status/${player.uid}.json?ns=${namespace}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  return res.status;
}

const bump = { seq: { '.sv': { increment: 1 } } };

async function presenceOf(uid: string, expected: { state: string; seq: number }) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const { status, body } = await ownerGet(`presence/${uid}`);
    if (
      status === 200 &&
      body.fields.state.stringValue === expected.state &&
      Number(body.fields.seq.integerValue) === expected.seq
    ) {
      return expected;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return (await ownerGet(`presence/${uid}`)).body;
}

describe('presenceMirror through the emulators', () => {
  let player: Player;

  beforeAll(() => {
    expect(databaseHost, 'run with the database emulator').toBeTruthy();
  });

  beforeEach(async () => {
    await clearFirestore();
    player = await signIn();
  });

  it('mirrors a connection and its removal into presence/{uid}', async () => {
    expect(await writeStatus(player, { 'connections/c1': true, ...bump })).toBe(200);
    expect(await presenceOf(player.uid, { state: 'online', seq: 1 })).toEqual({
      state: 'online',
      seq: 1,
    });

    expect(await writeStatus(player, { 'connections/c1': null, ...bump })).toBe(200);
    expect(await presenceOf(player.uid, { state: 'offline', seq: 2 })).toEqual({
      state: 'offline',
      seq: 2,
    });
  });

  it('keeps a player online while a second tab is still connected', async () => {
    await writeStatus(player, { 'connections/c1': true, ...bump });
    await writeStatus(player, { 'connections/c2': true, ...bump });
    await writeStatus(player, { 'connections/c1': null, ...bump });

    expect(await presenceOf(player.uid, { state: 'online', seq: 3 })).toEqual({
      state: 'online',
      seq: 3,
    });
  });
});
