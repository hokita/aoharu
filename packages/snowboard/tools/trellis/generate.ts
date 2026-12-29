import { createHash } from 'node:crypto';
import { basename } from 'node:path';

import { ENDPOINT, GENERATE_SETTINGS, generatePayload, schemaProblems } from './request.ts';
import type { Space } from './space.ts';

export type GenerationFiles = {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<Uint8Array>;
  write(path: string, bytes: Uint8Array): Promise<void>;
};

type GenerationPaths = { input: string; glb: string; record: string };

export type Generation = {
  space: Pick<Space, 'info' | 'upload' | 'predict' | 'download'>;
  files: GenerationFiles;
  paths: GenerationPaths;
  replace: boolean;
  spaceId: string;
  spaceSha: string;
  now: () => Date;
};

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export async function runGeneration({
  space,
  files,
  paths,
  replace,
  spaceId,
  spaceSha,
  now,
}: Generation) {
  if (!replace && (await files.exists(paths.glb))) {
    throw new Error(`${paths.glb} exists: pass --replace to generate a new one`);
  }
  const problems = schemaProblems(await space.info());
  if (problems.length > 0) throw new Error(problems.join('\n'));

  const image = await files.read(paths.input);
  const uploaded = await space.upload(image, basename(paths.input));
  const output = await space.predict(
    ENDPOINT.slice(1),
    generatePayload(uploaded, GENERATE_SETTINGS),
  );
  const glb = await space.download(output);

  const record = {
    space: spaceId,
    spaceSha,
    endpoint: ENDPOINT,
    settings: GENERATE_SETTINGS,
    input: { file: basename(paths.input), sha256: sha256(image) },
    output: { file: basename(paths.glb), sha256: sha256(glb), bytes: glb.length },
    generatedAt: now().toISOString(),
  };
  await files.write(paths.glb, glb);
  await files.write(paths.record, new TextEncoder().encode(`${JSON.stringify(record, null, 2)}\n`));
  return record;
}
