import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  get,
  goOffline,
  increment,
  onDisconnect,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { statusUpdate } from '../../src/net/presence';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-aoharu-rules',
    database: { rules: readFileSync('database.rules.json', 'utf8') },
  });
});

beforeEach(() => env.clearDatabase());

afterAll(() => env.cleanup());

const as = (uid: string) => env.authenticatedContext(uid).database();
const anon = () => env.unauthenticatedContext().database();

async function seed(path: string, value: unknown) {
  await env.withSecurityRulesDisabled((context) => set(ref(context.database(), path), value));
}

const connect = (uid: string, id: string) =>
  update(ref(as(uid), `status/${uid}`), { [`connections/${id}`]: true, seq: increment(1) });

async function stored(path: string): Promise<unknown> {
  let value: unknown = null;
  await env.withSecurityRulesDisabled(async (context) => {
    value = (await get(ref(context.database(), path))).val();
  });
  return value;
}

describe('the client presence writes', () => {
  it('accepts the disconnect cleanup the server runs once the tab is gone', async () => {
    const tab = as('u1');
    const status = ref(tab, 'status/u1');
    const bump = increment(1);
    await assertSucceeds(update(status, { seq: bump }));
    await assertSucceeds(
      onDisconnect(status).update(statusUpdate({ connection: 'c1', present: false }, bump)),
    );
    await assertSucceeds(update(status, statusUpdate({ connection: 'c1', present: true }, bump)));
    expect(await stored('status/u1')).toEqual({ connections: { c1: true }, seq: 2 });

    goOffline(tab);

    await expect.poll(() => stored('status/u1')).toEqual({ seq: 3 });
  });
});

describe('status/{uid}', () => {
  it('lets a player add and remove their own connection, bumping seq each time', async () => {
    await assertSucceeds(connect('u1', 'c1'));
    await assertSucceeds(
      update(ref(as('u1'), 'status/u1'), { 'connections/c1': null, seq: increment(1) }),
    );
  });

  it("refuses writes to another player's status and from signed-out callers", async () => {
    await connect('u1', 'c1');

    await assertFails(update(ref(as('u2'), 'status/u1'), { seq: 9 }));
    await assertFails(update(ref(anon(), 'status/u1'), { 'connections/c1': true, seq: 1 }));
  });

  it('refuses a seq that does not rise, and a status without seq', async () => {
    await seed('status/u1', { seq: 5, connections: { c1: true } });

    await assertFails(update(ref(as('u2'), 'status/u2'), { 'connections/c1': true }));
    await assertFails(remove(ref(as('u1'), 'status/u1/seq')));
    await assertFails(update(ref(as('u1'), 'status/u1'), { 'connections/c2': true, seq: 5 }));
    await assertFails(update(ref(as('u1'), 'status/u1'), { 'connections/c2': true, seq: 4 }));
    await assertSucceeds(update(ref(as('u1'), 'status/u1'), { 'connections/c2': true, seq: 6 }));
  });

  it('refuses deleting the status, which would reset seq', async () => {
    await seed('status/u1', { seq: 5, connections: { c1: true } });

    await assertFails(remove(ref(as('u1'), 'status/u1')));
  });

  it('accepts only true connections and no other fields', async () => {
    await assertFails(update(ref(as('u1'), 'status/u1'), { 'connections/c1': 'yes', seq: 1 }));
    await assertFails(update(ref(as('u1'), 'status/u1'), { name: 'x', seq: 1 }));
    await assertFails(update(ref(as('u1'), 'status/u1'), { seq: 'one' }));
  });

  it('lets a player read only their own status', async () => {
    await seed('status/u1', { seq: 1 });

    await assertSucceeds(get(ref(as('u1'), 'status/u1')));
    await assertFails(get(ref(as('u2'), 'status/u1')));
    await assertFails(get(ref(anon(), 'status/u1')));
  });
});

describe('everything else', () => {
  it('is closed to reads and writes', async () => {
    await assertFails(get(ref(as('u1'), '/')));
    await assertFails(set(ref(as('u1'), 'other/x'), 1));
    await assertFails(get(ref(as('u1'), 'status')));
  });
});
