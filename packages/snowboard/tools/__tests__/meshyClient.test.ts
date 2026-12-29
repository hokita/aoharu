import { describe, expect, it } from 'vitest';

import { MeshyError, openMeshy } from '../meshy/client.ts';

const API = 'https://api.meshy.ai/openapi/v2';
const KEY = 'msy_secret';

type Call = { url: string; method: string; headers: Headers; body: unknown };

function fakeMeshy(routes: Record<string, () => Response>) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ url, method, headers: new Headers(init.headers), body: init.body });
    const route = routes[`${method} ${url}`];
    return route ? route() : new Response('not found', { status: 404 });
  };
  return { calls, fetch };
}

const noSleep = async () => {};

function task(status: string, extra: Record<string, unknown> = {}) {
  return {
    id: 't1',
    type: 'rig',
    status,
    progress: 0,
    consumed_credits: 5,
    output: null,
    ...extra,
  };
}

describe('openMeshy', () => {
  it('reads the balance with the key as a bearer token', async () => {
    const fake = fakeMeshy({ [`GET ${API}/balance`]: () => Response.json({ balance: 970 }) });
    const meshy = openMeshy(KEY, fake.fetch, noSleep);
    expect(await meshy.balance()).toBe(970);
    expect(fake.calls[0]?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
  });

  it('creates a task with a JSON body and returns its id', async () => {
    const fake = fakeMeshy({
      [`POST ${API}/rigging`]: () => Response.json(task('PENDING'), { status: 202 }),
    });
    const meshy = openMeshy(KEY, fake.fetch, noSleep);
    expect(await meshy.create('/rigging', { input_task_id: 'a' })).toBe('t1');
    expect(fake.calls[0]?.headers.get('content-type')).toBe('application/json');
    expect(fake.calls[0]?.body).toBe('{"input_task_id":"a"}');
  });

  it('polls a task, waiting Retry-After seconds, until it finishes', async () => {
    const statuses = ['PENDING', 'IN_PROGRESS', 'SUCCEEDED'];
    const waits: number[] = [];
    const fake = fakeMeshy({
      [`GET ${API}/tasks/t1`]: () =>
        Response.json(task(statuses.shift() ?? 'SUCCEEDED', { output: { ok: true } }), {
          headers: { 'retry-after': '7' },
        }),
    });
    const meshy = openMeshy(KEY, fake.fetch, async (seconds) => {
      waits.push(seconds);
    });
    const done = await meshy.waitFor('t1');
    expect(done.status).toBe('SUCCEEDED');
    expect(done.consumedCredits).toBe(5);
    expect(done.output).toEqual({ ok: true });
    expect(waits).toEqual([7, 7]);
  });

  it('turns a failed task into an error with its reason', async () => {
    const fake = fakeMeshy({
      [`GET ${API}/tasks/t1`]: () =>
        Response.json(
          task('FAILED', {
            consumed_credits: 0,
            task_error: {
              type: 'invalid_input',
              code: 'model_not_riggable',
              message: 'no humanoid',
            },
          }),
        ),
    });
    const meshy = openMeshy(KEY, fake.fetch, noSleep);
    await expect(meshy.waitFor('t1')).rejects.toThrow(
      'task t1 FAILED: model_not_riggable: no humanoid',
    );
  });

  it('marks 402 answers as a credit stop and keeps the key out of the message', async () => {
    const fake = fakeMeshy({
      [`POST ${API}/rigging`]: () =>
        Response.json(
          {
            type: 'insufficient_credits',
            code: 'credit_limit_reached',
            message: `key ${KEY} hit its limit`,
          },
          { status: 402 },
        ),
    });
    const meshy = openMeshy(KEY, fake.fetch, noSleep);
    const error = await meshy.create('/rigging', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MeshyError);
    expect(error).toMatchObject({ status: 402, stop: true });
    expect(String(error)).toContain('[MESHY_API_KEY]');
    expect(String(error)).not.toContain(KEY);
  });

  it('downloads result files without sending the key to the asset host', async () => {
    const url = 'https://assets.meshy.ai/x/Character_output.glb?Expires=1';
    const fake = fakeMeshy({ [`GET ${url}`]: () => new Response(new Uint8Array([1, 2, 3])) });
    const meshy = openMeshy(KEY, fake.fetch, noSleep);
    expect(await meshy.download(url)).toEqual(new Uint8Array([1, 2, 3]));
    expect(fake.calls[0]?.headers.has('authorization')).toBe(false);
  });
});
