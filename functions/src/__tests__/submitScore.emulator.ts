import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  callAs,
  clearFirestore,
  connectFunctions,
  functionUrl,
  ORIGIN,
  ownerGet,
  ownerPatchInteger,
  signIn,
} from './emulatorClient';

beforeAll(connectFunctions);
beforeEach(clearFirestore);

let player = { uid: '', token: '' };

beforeEach(async () => {
  player = await signIn();
});

function callFunction(
  name: string,
  data: unknown,
  init: RequestInit = {},
  token: string | null = player.token,
) {
  return callAs(token, name, data, init);
}

const TEN_MINUTES_MS = 10 * 60 * 1000;

async function startRun(
  token: string,
  startedMsAgo: number,
  request: object = {},
): Promise<string> {
  const { status, body } = await callFunction('startRun', request, {}, token);
  expect(status).toBe(200);
  const runId: string = body.result.runId;
  if (startedMsAgo > 0) {
    await ownerPatchInteger(`runs/${runId}`, 'startedAt', Date.now() - startedMsAgo);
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

const storedBest = (uid: string) => ownerGet(`scores/bird_all/entries/${uid}`);
const storedBoard = () => ownerGet('leaderboards/bird');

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
    const res = await fetch(functionUrl('submitScore'), {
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

describe('per-game runs', () => {
  it('writes a snow score to the snow board and bests only', async () => {
    const runId = await startRun(player.token, TEN_MINUTES_MS, { gameKey: 'snow' });

    const res = await callFunction('submitScore', {
      gameKey: 'snow',
      score: 1240,
      name: 'ゆき',
      runId,
    });

    expect(res.status).toBe(200);
    expect((await ownerGet('leaderboards/snow')).body.fields.entries.arrayValue.values).toEqual([
      stored(player.uid, 'ゆき', 1240),
    ]);
    expect((await ownerGet(`scores/snow_all/entries/${player.uid}`)).body.fields.best).toEqual({
      integerValue: '1240',
    });
    expect((await storedBoard()).status).toBe(404);
    expect((await storedBest(player.uid)).status).toBe(404);
  });

  it('stores bird on a run started without a game, and refuses it for snow', async () => {
    const runId = await startRun(player.token, TEN_MINUTES_MS);

    expect((await ownerGet(`runs/${runId}`)).body.fields.gameKey).toEqual({ stringValue: 'bird' });
    const res = await callFunction('submitScore', {
      gameKey: 'snow',
      score: 1240,
      name: 'ゆき',
      runId,
    });
    expect(res.body.error).toEqual({ message: 'wrong game', status: 'FAILED_PRECONDITION' });
  });

  it('rejects a snow score of 2,400 fifty seconds into the run', async () => {
    const runId = await startRun(player.token, 50_000, { gameKey: 'snow' });

    const res = await callFunction('submitScore', {
      gameKey: 'snow',
      score: 2400,
      name: 'ゆき',
      runId,
    });

    expect(res.body.error).toEqual({ message: 'too fast', status: 'FAILED_PRECONDITION' });
    expect((await ownerGet('leaderboards/snow')).status).toBe(404);
  });

  it('refuses to start a run for a game it does not know', async () => {
    const res = await callFunction('startRun', { gameKey: 'chess' });

    expect(res).toEqual({
      status: 400,
      body: { error: { message: 'unknown game', status: 'INVALID_ARGUMENT' } },
    });
  });
});
