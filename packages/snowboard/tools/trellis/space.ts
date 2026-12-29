import type { FileRef } from './request.ts';
import { classifySpaceError, redactToken, type SpaceErrorKind } from './token.ts';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type FileOutput = { path: string; url?: string };

export class SpaceError extends Error {
  readonly kind: SpaceErrorKind;

  constructor(message: string, kind: SpaceErrorKind = classifySpaceError(message)) {
    super(message);
    this.name = 'SpaceError';
    this.kind = kind;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function* events(buffer: string): Generator<unknown> {
  for (const line of buffer.split('\n')) {
    if (line.startsWith('data:')) yield JSON.parse(line.slice(5));
  }
}

async function* sseMessages(response: Response): AsyncGenerator<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let pending = '';
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    pending += decoder.decode(chunk.value, { stream: true });
    const end = pending.lastIndexOf('\n\n');
    if (end < 0) continue;
    yield* events(pending.slice(0, end));
    pending = pending.slice(end + 2);
  }
  yield* events(pending);
}

function fileOutput(data: unknown): FileOutput {
  const first = Array.isArray(data) ? data[0] : undefined;
  if (!isRecord(first) || typeof first.path !== 'string') {
    throw new SpaceError('the Space returned no file', 'other');
  }
  return typeof first.url === 'string'
    ? { path: first.path, url: first.url }
    : { path: first.path };
}

export function openSpace(base: string, token: string, fetch: Fetch) {
  const sessionHash = crypto.randomUUID();
  const headers = { 'X-HF-Authorization': `Bearer ${token}` };
  const fail = (message: string, kind?: SpaceErrorKind) =>
    new SpaceError(redactToken(message, token), kind);

  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${base}${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
    });
    if (!response.ok) throw fail(`${path} answered ${response.status}: ${await response.text()}`);
    return response;
  }

  async function fnIndex(apiName: string): Promise<number> {
    const config: unknown = await (await request('/config')).json();
    const dependencies =
      isRecord(config) && Array.isArray(config.dependencies) ? config.dependencies : [];
    const index = dependencies.findIndex((d) => isRecord(d) && d.api_name === apiName);
    if (index < 0) throw fail(`the Space has no ${apiName} endpoint`, 'other');
    const id = dependencies[index].id;
    return typeof id === 'number' ? id : index;
  }

  async function result(apiName: string): Promise<FileOutput> {
    const stream = await request(`/gradio_api/queue/data?session_hash=${sessionHash}`);
    for await (const message of sseMessages(stream)) {
      if (!isRecord(message)) continue;
      if (message.msg === 'unexpected_error') throw fail(String(message.message));
      if (message.msg !== 'process_completed') continue;
      const output = isRecord(message.output) ? message.output : {};
      if (message.success !== true) throw fail(String(output.error ?? 'generation failed'));
      return fileOutput(output.data);
    }
    throw fail(`the Space closed the stream before ${apiName} finished`, 'other');
  }

  return {
    async info(): Promise<unknown> {
      return (await request('/gradio_api/info')).json();
    },

    async upload(bytes: Uint8Array, name: string): Promise<FileRef> {
      const form = new FormData();
      form.append('files', new Blob([Uint8Array.from(bytes)]), name);
      const paths: unknown = await (
        await request('/gradio_api/upload', { method: 'POST', body: form })
      ).json();
      if (!Array.isArray(paths) || typeof paths[0] !== 'string')
        throw fail('the upload returned no path', 'other');
      return { path: paths[0], meta: { _type: 'gradio.FileData' }, orig_name: name };
    },

    async predict(apiName: string, data: unknown[]): Promise<FileOutput> {
      const fn_index = await fnIndex(apiName);
      await request('/gradio_api/queue/join', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          data,
          fn_index,
          session_hash: sessionHash,
          event_data: null,
          trigger_id: null,
        }),
      });
      return result(apiName);
    },

    async download(output: FileOutput): Promise<Uint8Array> {
      const path = output.url?.startsWith(base)
        ? output.url.slice(base.length)
        : `/gradio_api/file=${output.path}`;
      return new Uint8Array(await (await request(path)).arrayBuffer());
    },
  };
}

export type Space = ReturnType<typeof openSpace>;
