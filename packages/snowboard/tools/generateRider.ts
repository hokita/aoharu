import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative } from 'node:path';

import { PACKAGE_DIR, TRELLIS_GLB, TRELLIS_INPUT, TRELLIS_RECORD } from './assetFiles.ts';
import { runGeneration } from './trellis/generate.ts';
import { openSpace, SpaceError } from './trellis/space.ts';
import { redactToken, requireToken } from './trellis/token.ts';

const SPACE_ID = 'microsoft/TRELLIS.2';
const SPACE_URL = 'https://microsoft-trellis-2.hf.space';

async function spaceSha(): Promise<string> {
  const response = await fetch(`https://huggingface.co/api/spaces/${SPACE_ID}`);
  const body: unknown = await response.json();
  if (typeof body === 'object' && body !== null && 'sha' in body && typeof body.sha === 'string')
    return body.sha;
  throw new Error(`could not read the commit of ${SPACE_ID}`);
}

if (process.env.CI) {
  console.error('rider:generate spends GPU quota and never runs in CI');
  process.exit(1);
}

function tokenOrExit(): string {
  try {
    return requireToken(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (!existsSync(TRELLIS_INPUT)) {
  console.error(`${relative(PACKAGE_DIR, TRELLIS_INPUT)} is missing: run pnpm rider:prep first`);
  process.exit(1);
}

const token = tokenOrExit();
try {
  const record = await runGeneration({
    space: openSpace(SPACE_URL, token, (url, init) => fetch(url, init)),
    files: {
      exists: async (path) => existsSync(path),
      read: async (path) => new Uint8Array(await readFile(path)),
      write: async (path, bytes) => {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, bytes);
      },
    },
    paths: { input: TRELLIS_INPUT, glb: TRELLIS_GLB, record: TRELLIS_RECORD },
    replace: process.argv.includes('--replace'),
    spaceId: SPACE_ID,
    spaceSha: await spaceSha(),
    now: () => new Date(),
  });
  console.log(
    `${relative(PACKAGE_DIR, TRELLIS_GLB)}: ${record.output.bytes} bytes from ${SPACE_ID}@${record.spaceSha.slice(0, 7)}`,
  );
} catch (error) {
  const message = redactToken(error instanceof Error ? error.message : String(error), token);
  const stop = error instanceof SpaceError && error.kind !== 'other';
  console.error(stop ? `stopped, ${error.kind} limit reached; not retrying: ${message}` : message);
  process.exit(stop ? 2 : 1);
}
