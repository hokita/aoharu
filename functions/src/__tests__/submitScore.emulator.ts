import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset; run this suite through firebase emulators:exec`);
  return value;
}

const project = requireEnv('GCLOUD_PROJECT');
const firestoreHost = requireEnv('FIRESTORE_EMULATOR_HOST');
const hubHost = requireEnv('FIREBASE_EMULATOR_HUB');
const documentsUrl = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents`;
const ORIGIN = 'http://localhost:5173';

let functionUrl = '';

beforeAll(async () => {
  const emulators = (await (await fetch(`http://${hubHost}/emulators`)).json()) as {
    functions: { host: string; port: number };
  };
  const { host, port } = emulators.functions;
  functionUrl = `http://${host}:${port}/${project}/asia-northeast1/submitScore`;
});

beforeEach(async () => {
  const cleared = await fetch(
    `http://${firestoreHost}/emulator/v1/projects/${project}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  expect(cleared.ok).toBe(true);
});

async function call(data: unknown, init: RequestInit = {}) {
  const res = await fetch(functionUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ data }),
    ...init,
  });
  return { status: res.status, body: await res.json() };
}

async function storedBoard() {
  const res = await fetch(`${documentsUrl}/leaderboards/bird`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return { status: res.status, body: await res.json() };
}

const stored = (name: string, score: number) => ({
  mapValue: {
    fields: {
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

  it('creates the board on the first score and stores numbers as integers', async () => {
    const { status, body } = await call({ gameKey: 'bird', score: 3, name: 'とり' });

    expect(status).toBe(200);
    expect(body).toEqual({
      result: { qualified: true, entries: [{ name: 'とり', score: 3, at: expect.any(Number) }] },
    });
    expect((await storedBoard()).body.fields).toEqual({
      entries: { arrayValue: { values: [stored('とり', 3)] } },
    });
  });

  it('keeps the stored top five when a score falls below them', async () => {
    const scores = [50, 40, 30, 20, 10];
    for (const [i, score] of scores.entries()) {
      expect((await call({ gameKey: 'bird', score, name: `p${i}` })).status).toBe(200);
    }

    const { status, body } = await call({ gameKey: 'bird', score: 5, name: 'late' });

    expect(status).toBe(200);
    expect(body.result.qualified).toBe(false);
    expect(body.result.entries.map((e: { score: number }) => e.score)).toEqual(scores);
    expect((await storedBoard()).body.fields.entries.arrayValue.values).toEqual(
      scores.map((score, i) => stored(`p${i}`, score)),
    );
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
    const res = await fetch(functionUrl, {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });

    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
});
