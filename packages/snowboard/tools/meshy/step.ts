import { createHash } from 'node:crypto';

import type { FinishedTask, Meshy as MeshyClient } from './client.ts';
import {
  type CallRecord,
  type Manifest,
  type OutputFile,
  recordCall,
  replaceCall,
  spentCredits,
  unretrievedCall,
  withoutSignatures,
} from './manifest.ts';
import { budgetOf, capProblem, MAX_TRIES, type Step, stepCost } from './plan.ts';
import { stepName, stepRequest } from './requests.ts';

export type StepFiles = {
  readCrop: (name: string) => Promise<Uint8Array>;
  readModel: (path: string) => Promise<Uint8Array>;
  write: (path: string, bytes: Uint8Array) => Promise<void>;
};

export type StepDeps = {
  meshy: MeshyClient;
  files: StepFiles;
  manifest: Manifest;
  now: () => Date;
  log: (line: string) => void;
  save: (manifest: Manifest) => Promise<void>;
};

export class CapError extends Error {}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(output: unknown, source: string): string {
  const value = source
    .split('.')
    .reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), output);
  if (typeof value !== 'string') throw new Error(`the task output has no ${source}`);
  return value;
}

function succeededTask(manifest: Manifest, step: string): string {
  const call = [...manifest.calls]
    .reverse()
    .find((c) => c.step === step && c.status === 'SUCCEEDED');
  if (!call) throw new Error(`run the ${step} step first`);
  return call.taskId;
}

async function retrieve(
  call: CallRecord,
  task: FinishedTask,
  step: Step,
  deps: StepDeps,
  manifest: Manifest,
): Promise<Manifest> {
  const downloads = stepRequest(step).downloads;
  const outputs: OutputFile[] = [];
  for (const download of downloads) {
    const bytes = await deps.meshy.download(pick(task.output, download.source));
    await deps.files.write(download.file, bytes);
    outputs.push({ ...download, sha256: sha256(bytes), bytes: bytes.length });
  }
  const balanceAfter = await deps.meshy.balance();
  return replaceCall(manifest, { ...call, balanceAfter, retrieved: true, outputs });
}

export async function runStep(step: Step, deps: StepDeps): Promise<Manifest> {
  const { meshy, files, manifest } = deps;
  const pending = unretrievedCall(manifest, stepName(step));
  if (pending) {
    deps.log(`${stepName(step)}: retrieving the outputs of paid task ${pending.taskId}`);
    return retrieve(pending, await meshy.waitFor(pending.taskId), step, deps, manifest);
  }

  const tries = MAX_TRIES[stepName(step)];
  const done = manifest.calls.filter((c) => c.step === stepName(step) && c.status === 'SUCCEEDED');
  if (tries !== undefined && done.length >= tries)
    throw new CapError(
      `${stepName(step)} may run ${tries} time(s); it already ran as ${done.map((c) => c.taskId).join(', ')}`,
    );

  const budget = budgetOf(stepName(step));
  const spent = spentCredits(manifest, budget);
  const problem = capProblem(spent, stepCost(step), budget);
  if (problem) throw new CapError(problem);

  const request = stepRequest(step);
  const crops = await Promise.all(
    request.crops.map(async (name) => ({ name, bytes: await files.readCrop(name) })),
  );
  const images = crops.map(
    ({ bytes }) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
  );
  const modelBytes = request.model ? await files.readModel(request.model) : null;
  const model = modelBytes
    ? `data:model/gltf-binary;base64,${Buffer.from(modelBytes).toString('base64')}`
    : '';
  const taskId = (name: string) => succeededTask(manifest, name);
  const body = request.body({ images, model, taskId });

  const balanceBefore = await meshy.balance();
  const id = await meshy.create(request.endpoint, body);
  deps.log(
    `${stepName(step)}: created task ${id}; if this run dies, find it with GET /tasks/${id}, do not re-create`,
  );
  const task = await meshy.waitFor(id);

  const cropFiles = crops.map(({ name, bytes }) => ({
    file: `crops/${name}.png`,
    sha256: sha256(bytes),
  }));
  const modelFile =
    request.model && modelBytes ? { file: request.model, sha256: sha256(modelBytes) } : null;
  const recordedValue = (value: unknown) =>
    value === images ? cropFiles : modelFile && value === model ? modelFile : value;
  const recorded = Object.fromEntries(
    Object.entries(body).map(([key, value]) => [key, recordedValue(value)]),
  );
  const call: CallRecord = {
    step: stepName(step),
    endpoint: request.endpoint,
    taskId: id,
    request: recorded,
    answer:
      request.downloads.length === 0 && isRecord(task.output)
        ? withoutSignatures(task.output)
        : null,
    status: task.status,
    consumedCredits: task.consumedCredits,
    balanceBefore,
    balanceAfter: null,
    finishedAt: deps.now().toISOString(),
    retrieved: false,
    outputs: [],
  };
  const paid = recordCall(manifest, call);
  await deps.save(paid);
  return retrieve(call, task, step, deps, paid);
}
