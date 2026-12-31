import type { FinishedTask, Meshy } from '../meshy/client.ts';
import { type CallRecord, emptyManifest, type Manifest, recordCall } from '../meshy/manifest.ts';
import type { StepFiles } from '../meshy/step.ts';

type Created = { path: string; body: Record<string, unknown> };

export function fakeMeshy(output: unknown, credits: number) {
  const created: Created[] = [];
  const balances = [500, 500 - credits];
  const meshy: Meshy = {
    balance: async () => balances.shift() ?? 0,
    create: async (path, body) => {
      created.push({ path, body });
      return `task-${created.length}`;
    },
    waitFor: async (id): Promise<FinishedTask> => ({
      id,
      status: 'SUCCEEDED',
      consumedCredits: credits,
      output,
    }),
    download: async () => new Uint8Array([7, 7]),
  };
  return { meshy, created };
}

export function memoryFiles() {
  const written = new Map<string, Uint8Array>();
  const files: StepFiles = {
    readCrop: async (name) => new TextEncoder().encode(name),
    readModel: async (path) => new TextEncoder().encode(path),
    write: async (path, bytes) => {
      written.set(path, bytes);
    },
  };
  return { files, written };
}

export const now = () => new Date('2026-12-30T01:02:03.000Z');
export const log = () => {};
export const save = async () => {};

export function done(step: string, taskId: string, credits = 0): CallRecord {
  return {
    step,
    endpoint: '/x',
    taskId,
    request: {},
    answer: null,
    status: 'SUCCEEDED',
    consumedCredits: credits,
    balanceBefore: 0,
    balanceAfter: 0,
    finishedAt: '2026-12-30T00:00:00.000Z',
    retrieved: true,
    outputs: [],
  };
}

export function withCalls(...calls: CallRecord[]): Manifest {
  return calls.reduce(recordCall, emptyManifest());
}
