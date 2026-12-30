import { type Budget, budgetOf } from './plan.ts';

export type OutputFile = { source: string; file: string; sha256: string; bytes: number };

export type CallRecord = {
  step: string;
  endpoint: string;
  taskId: string;
  request: Record<string, unknown>;
  answer: Record<string, unknown> | null;
  status: string;
  consumedCredits: number;
  balanceBefore: number;
  balanceAfter: number | null;
  finishedAt: string;
  retrieved: boolean;
  outputs: OutputFile[];
};

export type Manifest = { version: 1; calls: CallRecord[] };

const NOT_A_MANIFEST = 'not a Meshy manifest';
const SIGNED_URL_MARKS = ['Signature=', 'Expires='];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOutput(value: unknown): value is OutputFile {
  return (
    isRecord(value) &&
    typeof value.source === 'string' &&
    typeof value.file === 'string' &&
    typeof value.sha256 === 'string' &&
    typeof value.bytes === 'number'
  );
}

function isCall(value: unknown): value is CallRecord {
  return (
    isRecord(value) &&
    typeof value.step === 'string' &&
    typeof value.endpoint === 'string' &&
    typeof value.taskId === 'string' &&
    isRecord(value.request) &&
    (value.answer === null || isRecord(value.answer)) &&
    typeof value.status === 'string' &&
    typeof value.consumedCredits === 'number' &&
    typeof value.balanceBefore === 'number' &&
    (value.balanceAfter === null || typeof value.balanceAfter === 'number') &&
    typeof value.finishedAt === 'string' &&
    typeof value.retrieved === 'boolean' &&
    Array.isArray(value.outputs) &&
    value.outputs.every(isOutput)
  );
}

export function emptyManifest(): Manifest {
  return { version: 1, calls: [] };
}

export function parseManifest(value: unknown): Manifest {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.calls)) {
    throw new Error(NOT_A_MANIFEST);
  }
  const calls = value.calls;
  if (!calls.every(isCall)) throw new Error(NOT_A_MANIFEST);
  return { version: 1, calls };
}

export function recordCall(manifest: Manifest, call: CallRecord): Manifest {
  return { ...manifest, calls: [...manifest.calls, call] };
}

export function replaceCall(manifest: Manifest, call: CallRecord): Manifest {
  return {
    ...manifest,
    calls: manifest.calls.map((c) => (c.taskId === call.taskId ? call : c)),
  };
}

export function unretrievedCall(manifest: Manifest, step: string): CallRecord | undefined {
  return manifest.calls.find((c) => c.step === step && !c.retrieved);
}

export function spentCredits(manifest: Manifest, budget: Budget): number {
  return manifest.calls.reduce(
    (total, call) => (budgetOf(call.step) === budget ? total + call.consumedCredits : total),
    0,
  );
}

export function manifestJson(manifest: Manifest, key: string): string {
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  if (json.includes(key)) throw new Error('the manifest would contain the API key');
  if (SIGNED_URL_MARKS.some((mark) => json.includes(mark))) {
    throw new Error('the manifest would contain a signed download URL');
  }
  return json;
}

function unsigned(value: unknown): unknown {
  if (typeof value === 'string' && URL.canParse(value)) {
    const url = new URL(value);
    return url.search ? `${url.origin}${url.pathname}` : value;
  }
  if (Array.isArray(value)) return value.map(unsigned);
  if (isRecord(value)) return withoutSignatures(value);
  return value;
}

export function withoutSignatures(answer: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(answer).map(([key, value]) => [key, unsigned(value)]));
}
