import { createHash } from 'node:crypto';

import type { Meshy } from './client.ts';
import { type Manifest, type OutputFile, recordCall, spentCredits } from './manifest.ts';
import { capProblem, type Step, stepCost } from './plan.ts';
import { stepName, stepRequest } from './requests.ts';

export type StepFiles = {
  readCrop: (name: string) => Promise<Uint8Array>;
  write: (path: string, bytes: Uint8Array) => Promise<void>;
};

export type StepDeps = {
  meshy: Meshy;
  files: StepFiles;
  manifest: Manifest;
  now: () => Date;
  log: (line: string) => void;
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

export async function runStep(step: Step, deps: StepDeps): Promise<Manifest> {
  const { meshy, files, manifest } = deps;
  const problem = capProblem(spentCredits(manifest), stepCost(step));
  if (problem) throw new CapError(problem);

  const request = stepRequest(step);
  const crops = await Promise.all(
    request.crops.map(async (name) => ({ name, bytes: await files.readCrop(name) })),
  );
  const images = crops.map(
    ({ bytes }) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
  );
  const taskId = (name: string) => succeededTask(manifest, name);
  const body = request.body({ images, taskId });

  const balanceBefore = await meshy.balance();
  const id = await meshy.create(request.endpoint, body);
  deps.log(
    `${stepName(step)}: created task ${id}; if this run dies, find it with GET /tasks/${id}, do not re-create`,
  );
  const task = await meshy.waitFor(id);

  const outputs: OutputFile[] = [];
  for (const download of request.downloads) {
    const bytes = await meshy.download(pick(task.output, download.source));
    await files.write(download.file, bytes);
    outputs.push({ ...download, sha256: sha256(bytes), bytes: bytes.length });
  }
  const balanceAfter = await meshy.balance();

  const recorded =
    crops.length > 0
      ? {
          ...body,
          image_urls: crops.map(({ name, bytes }) => ({
            file: `crops/${name}.png`,
            sha256: sha256(bytes),
          })),
        }
      : body;
  return recordCall(manifest, {
    step: stepName(step),
    endpoint: request.endpoint,
    taskId: id,
    request: recorded,
    answer: request.downloads.length === 0 && isRecord(task.output) ? task.output : null,
    status: task.status,
    consumedCredits: task.consumedCredits,
    balanceBefore,
    balanceAfter,
    finishedAt: deps.now().toISOString(),
    outputs,
  });
}
