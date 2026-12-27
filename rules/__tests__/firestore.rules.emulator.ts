import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lobbyQuery } from '../../src/net/lobbyQuery';
import { emptyRoom, playingRoom, validSuggestion } from './fixtures';

let env: RulesTestEnvironment;
let anon: ReturnType<RulesTestContext['firestore']>;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-aoharu-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  anon = env.unauthenticatedContext().firestore();
});

afterAll(() => env.cleanup());

async function seed(path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), path), data));
}

describe('leaderboards', () => {
  it('lets anyone read a board', () => assertSucceeds(getDoc(doc(anon, 'leaderboards/bird'))));

  it('denies client writes to leaderboards', () =>
    assertFails(setDoc(doc(anon, 'leaderboards/bird'), { entries: [] })));
});

describe('scores', () => {
  const best = { uid: 'u1', name: 'とり', best: 25, at: 1 };

  it('lets anyone read a player best', async () => {
    await seed('scores/bird_all/entries/u1', best);
    await assertSucceeds(getDoc(doc(anon, 'scores/bird_all/entries/u1')));
  });

  it('denies client writes, even to the player own row', async () => {
    await assertFails(setDoc(doc(anon, 'scores/bird_all/entries/u1'), best));
    const signedIn = env.authenticatedContext('u1').firestore();
    await assertFails(setDoc(doc(signedIn, 'scores/bird_all/entries/u1'), best));
    await assertFails(setDoc(doc(signedIn, 'scores/bird_all'), { open: true }));
  });
});

describe('users', () => {
  const profile = { name: 'あお', friendCode: 'ABCDEFGH', friendCount: 1, createdAt: 1 };
  const as = (uid: string) => env.authenticatedContext(uid).firestore();

  beforeEach(async () => {
    await seed('users/A', profile);
    await seed('users/B', { ...profile, name: 'みどり' });
    await seed('users/B/friends/F', { since: 1 });
    await seed('users/B/requests/R', { name: 'りん', at: 1 });
  });

  it('lets a player read their own profile, friends and requests', async () => {
    await assertSucceeds(getDoc(doc(as('B'), 'users/B')));
    await assertSucceeds(getDoc(doc(as('B'), 'users/B/friends/F')));
    await assertSucceeds(getDoc(doc(as('B'), 'users/B/requests/R')));
  });

  it('keeps uid A out of users/B/friends and users/B/requests', async () => {
    await assertFails(getDoc(doc(as('A'), 'users/B/friends/F')));
    await assertFails(getDoc(doc(as('A'), 'users/B/requests/R')));
    await assertFails(getDoc(doc(anon, 'users/B/friends/F')));
  });

  it("shows a profile to the player's friends but not to strangers", async () => {
    await assertSucceeds(getDoc(doc(as('F'), 'users/B')));
    await assertFails(getDoc(doc(as('A'), 'users/B')));
    await assertFails(getDoc(doc(anon, 'users/B')));
  });

  it("denies every client write, even to the player's own documents", async () => {
    await assertFails(setDoc(doc(as('B'), 'users/B'), profile));
    await assertFails(setDoc(doc(as('B'), 'users/B/friends/A'), { since: 1 }));
    await assertFails(setDoc(doc(as('A'), 'users/B/requests/A'), { name: 'あお', at: 1 }));
  });

  it('hides friend codes from every client', async () => {
    await seed('friendCodes/ABCDEFGH', { uid: 'A' });
    await assertFails(getDoc(doc(as('A'), 'friendCodes/ABCDEFGH')));
    await assertFails(setDoc(doc(as('A'), 'friendCodes/ZZZZZZZZ'), { uid: 'A' }));
  });
});

describe('runs', () => {
  const run = { uid: 'u1', startedAt: 1, used: false };

  it('hides runs from every client, including their owner', async () => {
    await seed('runs/r1', run);
    await assertFails(getDoc(doc(anon, 'runs/r1')));
    await assertFails(getDoc(doc(env.authenticatedContext('u1').firestore(), 'runs/r1')));
  });

  it('denies client writes, so no one can start or backdate a run directly', async () => {
    const owner = env.authenticatedContext('u1').firestore();
    await assertFails(setDoc(doc(owner, 'runs/r1'), run));
    await assertFails(setDoc(doc(anon, 'runs/r1'), run));
  });
});

describe('rooms', () => {
  const player = () => env.authenticatedContext('uid-a').firestore();

  it('lets a signed-in player read a room, and nobody signed out', async () => {
    await seed('rooms/ABC234', emptyRoom);
    await assertSucceeds(getDoc(doc(player(), 'rooms/ABC234')));
    await assertFails(getDoc(doc(anon, 'rooms/ABC234')));
  });

  it('lets a signed-in player list the lobby, and nobody signed out', async () => {
    await seed('rooms/ABC234', { ...emptyRoom, updatedAt: Date.now() });
    const listed = await assertSucceeds(
      getDocs(lobbyQuery(collection(player(), 'rooms'), Date.now())),
    );
    await assertFails(getDocs(lobbyQuery(collection(anon, 'rooms'), Date.now())));
    expect(listed.docs.map((entry) => entry.id)).toEqual(['ABC234']);
  });

  it('refuses the writes an old bundle makes to rooms/life', async () => {
    await assertFails(setDoc(doc(player(), 'rooms/life'), emptyRoom));
    await seed('rooms/life', emptyRoom);
    await assertFails(setDoc(doc(player(), 'rooms/life'), { ...emptyRoom, version: 2 }));
    await assertFails(setDoc(doc(player(), 'rooms/life'), { ...playingRoom, version: 2 }));
    await assertFails(setDoc(doc(anon, 'rooms/life'), { ...emptyRoom, version: 2 }));
  });

  it('keeps every client write off a room, so only lifeAction changes it', async () => {
    await assertFails(setDoc(doc(player(), 'rooms/ABC234'), emptyRoom));
    await seed('rooms/ABC234', emptyRoom);
    await assertFails(setDoc(doc(player(), 'rooms/ABC234'), { ...emptyRoom, version: 2 }));
    await assertFails(deleteDoc(doc(player(), 'rooms/ABC234')));
  });
});

describe('presence', () => {
  const player = () => env.authenticatedContext('uid-a').firestore();

  it("lets a signed-in player read anyone's presence, and nobody signed out", async () => {
    await seed('presence/uid-b', { state: 'online', seq: 1 });

    await assertSucceeds(getDoc(doc(player(), 'presence/uid-b')));
    await assertFails(getDoc(doc(anon, 'presence/uid-b')));
  });

  it('keeps every client write off presence, so only the mirror writes it', async () => {
    await assertFails(setDoc(doc(player(), 'presence/uid-a'), { state: 'online', seq: 99 }));
  });
});

describe('suggestions', () => {
  const suggest = (fields: Record<string, unknown>) =>
    addDoc(collection(anon, 'suggestions'), {
      ...validSuggestion,
      createdAt: serverTimestamp(),
      ...fields,
    });

  it('accepts a valid suggestion', () => assertSucceeds(suggest({})));

  it('rejects a suggestion longer than 40 chars', () =>
    assertFails(suggest({ text: 'x'.repeat(41) })));

  it('rejects an empty suggestion', () => assertFails(suggest({ text: '' })));

  it('rejects a name longer than 20 chars', () => assertFails(suggest({ name: 'x'.repeat(21) })));

  it('rejects an unknown stage or tier', async () => {
    await assertFails(suggest({ stage: '中学' }));
    await assertFails(suggest({ tier: 'okay' }));
  });

  it('rejects a client-chosen createdAt', () => assertFails(suggest({ createdAt: new Date(0) })));

  it('rejects an unknown key', () => assertFails(suggest({ extra: true })));

  it('never lets a client read, update or delete one', async () => {
    await seed('suggestions/s1', { ...validSuggestion, createdAt: new Date(0) });
    await assertFails(getDoc(doc(anon, 'suggestions/s1')));
    await assertFails(
      setDoc(doc(anon, 'suggestions/s1'), {
        ...validSuggestion,
        text: 'x',
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(anon, 'suggestions/s1')));
  });
});

describe('everything else', () => {
  it('denies other rooms', async () => {
    await assertFails(getDoc(doc(anon, 'rooms/other')));
    await assertFails(setDoc(doc(anon, 'rooms/other'), emptyRoom));
  });

  it('denies unknown collections', async () => {
    await assertFails(getDoc(doc(anon, 'users/u1')));
    await assertFails(setDoc(doc(anon, 'users/u1'), { name: 'x' }));
  });
});
