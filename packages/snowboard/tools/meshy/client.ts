import { redactKey } from './key.ts';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export type Sleep = (seconds: number) => Promise<void>;

export type FinishedTask = {
  id: string;
  status: 'SUCCEEDED';
  consumedCredits: number;
  output: unknown;
};

const API = 'https://api.meshy.ai/openapi/v2';
const DEFAULT_WAIT_SECONDS = 5;
const FINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELED']);

export class MeshyError extends Error {
  readonly status: number;
  readonly stop: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'MeshyError';
    this.status = status;
    this.stop = status === 402 || status === 403;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function describeError(body: unknown): string {
  if (!isRecord(body)) return String(body);
  const code = typeof body.code === 'string' ? body.code : 'error';
  return `${code}: ${String(body.message ?? '')}`;
}

function waitSeconds(response: Response): number {
  const seconds = Number(response.headers.get('retry-after'));
  return seconds > 0 ? seconds : DEFAULT_WAIT_SECONDS;
}

export function openMeshy(key: string, fetch: Fetch, sleep: Sleep) {
  const fail = (message: string, status: number) => new MeshyError(redactKey(message, key), status);

  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${API}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${key}`, ...init.headers },
    });
    if (response.ok) return response;
    const text = await response.text();
    const body: unknown = text.startsWith('{') ? JSON.parse(text) : text;
    throw fail(`${path} answered ${response.status}: ${describeError(body)}`, response.status);
  }

  async function readTask(id: string): Promise<{ task: Record<string, unknown>; wait: number }> {
    const response = await request(`/tasks/${id}`);
    const task: unknown = await response.json();
    if (!isRecord(task)) throw fail(`task ${id} is not an object`, response.status);
    return { task, wait: waitSeconds(response) };
  }

  return {
    async balance(): Promise<number> {
      const body: unknown = await (await request('/balance')).json();
      if (!isRecord(body) || typeof body.balance !== 'number')
        throw fail('no balance in answer', 200);
      return body.balance;
    },

    async create(path: string, body: Record<string, unknown>): Promise<string> {
      const response = await request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const task: unknown = await response.json();
      if (!isRecord(task) || typeof task.id !== 'string')
        throw fail(`${path} returned no task id`, 202);
      return task.id;
    },

    async waitFor(id: string): Promise<FinishedTask> {
      for (let read = await readTask(id); ; read = await readTask(id)) {
        const { task, wait } = read;
        if (!FINAL.has(String(task.status))) {
          await sleep(wait);
          continue;
        }
        if (task.status !== 'SUCCEEDED') {
          const error = isRecord(task.task_error)
            ? describeError(task.task_error)
            : 'no reason given';
          throw fail(`task ${id} ${String(task.status)}: ${error}`, 200);
        }
        const credits = typeof task.consumed_credits === 'number' ? task.consumed_credits : 0;
        return { id, status: 'SUCCEEDED', consumedCredits: credits, output: task.output };
      }
    },

    async download(url: string): Promise<Uint8Array> {
      const response = await fetch(url);
      if (!response.ok) throw fail(`download answered ${response.status}`, response.status);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

export type Meshy = ReturnType<typeof openMeshy>;
