import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';
import { type GenerationFiles, runGeneration } from '../trellis/generate.ts';
import { ENDPOINT_PARAMETERS, GENERATE_SETTINGS } from '../trellis/request.ts';
import type { FileOutput } from '../trellis/space.ts';

const IMAGE = new Uint8Array([137, 80, 78, 71]);
const GLB = new Uint8Array([103, 108, 84, 70, 2]);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function memoryFiles(
  existing: Record<string, Uint8Array> = {},
): GenerationFiles & { written: Map<string, Uint8Array> } {
  const written = new Map<string, Uint8Array>(Object.entries(existing));
  return {
    written,
    exists: async (path) => written.has(path),
    read: async (path) => {
      const bytes = written.get(path);
      if (!bytes) throw new Error(`missing ${path}`);
      return bytes;
    },
    write: async (path, bytes) => {
      written.set(path, bytes);
    },
  };
}

function fakeSpace(parameters: readonly string[] = ENDPOINT_PARAMETERS) {
  const log: string[] = [];
  return {
    log,
    space: {
      info: async () => ({
        named_endpoints: {
          '/generate_glb': { parameters: parameters.map((parameter_name) => ({ parameter_name })) },
        },
      }),
      upload: async (_bytes: Uint8Array, name: string) => {
        log.push(`upload ${name}`);
        return {
          path: `/tmp/${name}`,
          meta: { _type: 'gradio.FileData' as const },
          orig_name: name,
        };
      },
      predict: async (apiName: string, data: unknown[]): Promise<FileOutput> => {
        log.push(`predict ${apiName} ${data.length}`);
        return { path: '/tmp/sample.glb' };
      },
      download: async () => {
        log.push('download');
        return GLB;
      },
    },
  };
}

const paths = {
  input: 'in/front.png',
  glb: 'src/rider.trellis.glb',
  record: 'src/rider.trellis.json',
};
const context = {
  spaceId: 'microsoft/TRELLIS.2',
  spaceSha: 'f345c52',
  now: () => new Date('2026-12-30T03:00:00Z'),
};

describe('runGeneration', () => {
  it('generates once and records how the GLB was made', async () => {
    const files = memoryFiles({ [paths.input]: IMAGE });
    const { space, log } = fakeSpace();
    await runGeneration({ ...context, space, files, paths, replace: false });

    expect(log).toEqual([
      'upload front.png',
      `predict generate_glb ${ENDPOINT_PARAMETERS.length}`,
      'download',
    ]);
    expect(files.written.get(paths.glb)).toEqual(GLB);
    const record = JSON.parse(new TextDecoder().decode(files.written.get(paths.record)));
    expect(record).toEqual({
      space: 'microsoft/TRELLIS.2',
      spaceSha: 'f345c52',
      endpoint: '/generate_glb',
      settings: GENERATE_SETTINGS,
      input: { file: 'front.png', sha256: sha(IMAGE) },
      output: { file: 'rider.trellis.glb', sha256: sha(GLB), bytes: GLB.length },
      generatedAt: '2026-12-30T03:00:00.000Z',
    });
  });

  it('refuses to spend quota when a generated GLB is already there', async () => {
    const files = memoryFiles({ [paths.input]: IMAGE, [paths.glb]: GLB });
    const { space, log } = fakeSpace();
    await expect(
      runGeneration({ ...context, space, files, paths, replace: false }),
    ).rejects.toThrow('src/rider.trellis.glb exists: pass --replace to generate a new one');
    expect(log).toEqual([]);
  });

  it('stops before uploading when the endpoint changed', async () => {
    const files = memoryFiles({ [paths.input]: IMAGE });
    const { space, log } = fakeSpace(['image', 'seed']);
    await expect(runGeneration({ ...context, space, files, paths, replace: true })).rejects.toThrow(
      '/generate_glb parameters changed',
    );
    expect(log).toEqual([]);
  });
});
