import { describe, expect, it } from 'vitest';

import { openSpace, SpaceError } from '../trellis/space.ts';

const BASE = 'https://example-space.hf.space';
const TOKEN = 'hf_secret';

type Call = { url: string; method: string; headers: Headers; body: unknown };

function sse(messages: unknown[]): Response {
  const text = messages.map((m) => `data: ${JSON.stringify(m)}\n\n`).join('');
  const bytes = new TextEncoder().encode(text);
  const half = Math.floor(bytes.length / 2);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, half));
      controller.enqueue(bytes.slice(half));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

function fakeSpace(stream: unknown[], status = 200) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: init.body,
    });
    const path = url.slice(BASE.length);
    if (path === '/config') {
      return Response.json({
        dependencies: [
          { id: 3, api_name: 'start_session' },
          { id: 7, api_name: 'generate_glb' },
        ],
      });
    }
    if (path === '/gradio_api/upload') return Response.json(['/tmp/gradio/x/front.png']);
    if (path === '/gradio_api/queue/join') {
      return status === 200
        ? Response.json({ event_id: 'e1' })
        : new Response('You have exceeded your ZeroGPU runs limit', { status });
    }
    if (path.startsWith('/gradio_api/queue/data')) return sse(stream);
    if (path.startsWith('/gradio_api/file='))
      return new Response(new Uint8Array([103, 108, 84, 70]));
    return new Response('not found', { status: 404 });
  };
  return { calls, fetch };
}

const completed = {
  msg: 'process_completed',
  success: true,
  output: {
    data: [
      { path: '/tmp/gradio/x/sample.glb', url: `${BASE}/gradio_api/file=/tmp/gradio/x/sample.glb` },
    ],
  },
};

describe('openSpace', () => {
  it('uploads, joins the queue once, waits for the result and downloads it', async () => {
    const { calls, fetch } = fakeSpace([
      { msg: 'estimation' },
      { msg: 'process_starts' },
      { msg: 'heartbeat' },
      completed,
    ]);
    const space = openSpace(BASE, TOKEN, fetch);
    const image = await space.upload(new Uint8Array([1, 2]), 'front.png');
    const output = await space.predict('generate_glb', [image, 0]);
    const bytes = await space.download(output);

    expect(image).toEqual({
      path: '/tmp/gradio/x/front.png',
      meta: { _type: 'gradio.FileData' },
      orig_name: 'front.png',
    });
    expect([...bytes]).toEqual([103, 108, 84, 70]);
    const join = calls.filter((c) => c.url.endsWith('/queue/join'));
    expect(join).toHaveLength(1);
    expect(JSON.parse(String(join[0]?.body))).toMatchObject({ fn_index: 7, data: [image, 0] });
  });

  it('authenticates every request with the X-HF-Authorization header only', async () => {
    const { calls, fetch } = fakeSpace([completed]);
    const space = openSpace(BASE, TOKEN, fetch);
    await space.download(
      await space.predict('generate_glb', [await space.upload(new Uint8Array([1]), 'a.png')]),
    );
    expect(calls.length).toBeGreaterThan(3);
    for (const call of calls) {
      expect(call.headers.get('X-HF-Authorization')).toBe(`Bearer ${TOKEN}`);
      expect(call.headers.get('Authorization')).toBeNull();
    }
  });

  it('turns a failed event into a classified error without the token', async () => {
    const { fetch } = fakeSpace([
      {
        msg: 'process_completed',
        success: false,
        output: {
          error: `You have exceeded your GPU quota (60s left vs. 240s requested) for ${TOKEN}`,
        },
      },
    ]);
    const error = await openSpace(BASE, TOKEN, fetch)
      .predict('generate_glb', [])
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SpaceError);
    expect(error).toMatchObject({ kind: 'quota' });
    expect(String(error)).not.toContain(TOKEN);
  });

  it('classifies an HTTP refusal of the queue', async () => {
    const { fetch } = fakeSpace([], 429);
    await expect(openSpace(BASE, TOKEN, fetch).predict('generate_glb', [])).rejects.toMatchObject({
      kind: 'quota',
    });
  });

  it('fails when the stream ends without a result', async () => {
    const { fetch } = fakeSpace([{ msg: 'estimation' }]);
    await expect(openSpace(BASE, TOKEN, fetch).predict('generate_glb', [])).rejects.toMatchObject({
      kind: 'other',
      message: 'the Space closed the stream before generate_glb finished',
    });
  });

  it('fails on an unknown endpoint before joining the queue', async () => {
    const { calls, fetch } = fakeSpace([completed]);
    await expect(openSpace(BASE, TOKEN, fetch).predict('missing', [])).rejects.toThrow(
      'the Space has no missing endpoint',
    );
    expect(calls.some((c) => c.url.endsWith('/queue/join'))).toBe(false);
  });
});
