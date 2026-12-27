import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset; run this suite through firebase emulators:exec`);
  return value;
}

const project = requireEnv('GCLOUD_PROJECT');
const firestoreHost = requireEnv('FIRESTORE_EMULATOR_HOST');
const hubHost = requireEnv('FIREBASE_EMULATOR_HUB');
const authHost = requireEnv('FIREBASE_AUTH_EMULATOR_HOST');
const documentsUrl = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents`;
const ORIGIN = 'http://localhost:5173';

let functionsBase = '';

beforeAll(async () => {
  const emulators = (await (await fetch(`http://${hubHost}/emulators`)).json()) as {
    functions: { host: string; port: number };
  };
  const { host, port } = emulators.functions;
  functionsBase = `http://${host}:${port}/${project}/asia-northeast1`;
});

beforeEach(async () => {
  const cleared = await fetch(
    `http://${firestoreHost}/emulator/v1/projects/${project}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  expect(cleared.ok).toBe(true);
});

async function signIn(): Promise<{ uid: string; token: string }> {
  const res = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, token: body.idToken };
}

let player = { uid: '', token: '' };

beforeEach(async () => {
  player = await signIn();
});

async function callFunction(
  name: string,
  data: unknown,
  init: RequestInit = {},
  token: string | null = player.token,
) {
  const auth: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  const res = await fetch(`${functionsBase}/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...auth },
    body: JSON.stringify({ data }),
    ...init,
  });
  return { status: res.status, body: await res.json() };
}

const TEN_MINUTES_MS = 10 * 60 * 1000;

async function startRun(token: string, startedMsAgo: number): Promise<string> {
  const { status, body } = await callFunction('startRun', {}, {}, token);
  expect(status).toBe(200);
  const runId: string = body.result.runId;
  if (startedMsAgo > 0) {
    const backdated = await fetch(`${documentsUrl}/runs/${runId}?updateMask.fieldPaths=startedAt`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: { startedAt: { integerValue: String(Date.now() - startedMsAgo) } },
      }),
    });
    expect(backdated.ok).toBe(true);
  }
  return runId;
}

async function call(data: unknown, init: RequestInit = {}, token: string | null = player.token) {
  if (token === null || typeof data !== 'object' || data === null) {
    return callFunction('submitScore', data, init, token);
  }
  const runId = await startRun(token, TEN_MINUTES_MS);
  return callFunction('submitScore', { ...data, runId }, init, token);
}

async function storedBest(uid: string) {
  const res = await fetch(`${documentsUrl}/scores/bird_all/entries/${uid}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return { status: res.status, body: await res.json() };
}

async function storedBoard() {
  const res = await fetch(`${documentsUrl}/leaderboards/bird`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return { status: res.status, body: await res.json() };
}

const stored = (uid: string, name: string, score: number) => ({
  mapValue: {
    fields: {
      uid: { stringValue: uid },
      name: { stringValue: name },
      score: { integerValue: String(score) },
      at: { integerValue: expect.stringMatching(/^\d+$/) },
    },
  },
});

describe('submitScore over the callable protocol', () => {
  it.each([
    [{ gameKey: 'cat', score: 3, name: 'a' }, 'unknown game'],
    [{ gameKey: 'bird', score: 0, name: 'a' }, 'invalid score'],
    [{ gameKey: 'bird', score: 3, name: '' }, 'invalid name'],
  ])('answers %o with 400 INVALID_ARGUMENT "%s" and writes nothing', async (data, message) => {
    expect(await call(data)).toEqual({
      status: 400,
      body: { error: { message, status: 'INVALID_ARGUMENT' } },
    });
    expect((await storedBoard()).status).toBe(404);
  });

  it('answers a call without auth with 401 UNAUTHENTICATED and writes nothing', async () => {
    const { status, body } = await call({ gameKey: 'bird', score: 3, name: 'とり' }, {}, null);

    expect(status).toBe(401);
    expect(body.error.status).toBe('UNAUTHENTICATED');
    expect((await storedBoard()).status).toBe(404);
  });

  it('creates the board and the player best on the first score', async () => {
    const { status, body } = await call({ gameKey: 'bird', score: 3, name: 'とり' });

    expect(status).toBe(200);
    expect(body).toEqual({
      result: {
        qualified: true,
        best: 3,
        entries: [{ uid: player.uid, name: 'とり', score: 3, at: expect.any(Number) }],
      },
    });
    expect((await storedBoard()).body.fields).toEqual({
      entries: { arrayValue: { values: [stored(player.uid, 'とり', 3)] } },
    });
    expect((await storedBest(player.uid)).body.fields.best).toEqual({ integerValue: '3' });
  });

  it('keeps the stored top five when a score falls below them, but records the best', async () => {
    const scores = [50, 40, 30, 20, 10];
    const uids: string[] = [];
    for (const [i, score] of scores.entries()) {
      const other = await signIn();
      uids.push(other.uid);
      const res = await call({ gameKey: 'bird', score, name: `p${i}` }, {}, other.token);
      expect(res.status).toBe(200);
    }

    const { status, body } = await call({ gameKey: 'bird', score: 5, name: 'late' });

    expect(status).toBe(200);
    expect(body.result).toMatchObject({ qualified: false, best: 5 });
    expect(body.result.entries.map((e: { score: number }) => e.score)).toEqual(scores);
    expect((await storedBoard()).body.fields.entries.arrayValue.values).toEqual(
      scores.map((score, i) => stored(uids[i], `p${i}`, score)),
    );
    expect((await storedBest(player.uid)).body.fields.best).toEqual({ integerValue: '5' });
  });

  it.each([
    ['a GET', { method: 'GET', body: undefined }],
    ['a POST without data', { body: '{}' }],
    [
      'a text/plain POST',
      { headers: { 'Content-Type': 'text/plain', Origin: ORIGIN }, body: '{"data":{}}' },
    ],
  ])('rejects %s as 400 Bad Request', async (_label, init) => {
    expect(await call(undefined, init)).toEqual({
      status: 400,
      body: { error: { message: 'Bad Request', status: 'INVALID_ARGUMENT' } },
    });
  });

  it('answers the CORS preflight for the game origin', async () => {
    const res = await fetch(`${functionsBase}/submitScore`, {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });

    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
});

describe('run tokens', () => {
  it('refuses to start a run without auth', async () => {
    const { status, body } = await callFunction('startRun', {}, {}, null);

    expect(status).toBe(401);
    expect(body.error.status).toBe('UNAUTHENTICATED');
  });

  it('rejects a score of 50 two seconds into the run', async () => {
    const runId = await startRun(player.token, 2000);

    const res = await callFunction('submitScore', {
      gameKey: 'bird',
      score: 50,
      name: 'とり',
      runId,
    });

    expect(res).toEqual({
      status: 400,
      body: { error: { message: 'too fast', status: 'FAILED_PRECONDITION' } },
    });
    expect((await storedBoard()).status).toBe(404);
  });

  it('rejects a reused run and keeps the first score only', async () => {
    const runId = await startRun(player.token, TEN_MINUTES_MS);
    const first = await callFunction('submitScore', {
      gameKey: 'bird',
      score: 3,
      name: 'とり',
      runId,
    });
    expect(first.status).toBe(200);

    const again = await callFunction('submitScore', {
      gameKey: 'bird',
      score: 9,
      name: 'とり',
      runId,
    });

    expect(again).toEqual({
      status: 400,
      body: { error: { message: 'run already used', status: 'FAILED_PRECONDITION' } },
    });
    expect((await storedBest(player.uid)).body.fields.best).toEqual({ integerValue: '3' });
  });

  it('rejects another player using my run', async () => {
    const runId = await startRun(player.token, TEN_MINUTES_MS);
    const other = await signIn();

    const res = await callFunction(
      'submitScore',
      { gameKey: 'bird', score: 3, name: 'よこどり', runId },
      {},
      other.token,
    );

    expect(res.body.error).toEqual({ message: 'not your run', status: 'FAILED_PRECONDITION' });
  });
});
