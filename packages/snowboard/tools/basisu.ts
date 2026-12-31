import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { basisuArgs, type Encoder } from './ktx2.ts';

export const basisuEncoder =
  (command: string): Encoder =>
  async (bytes, kind) => {
    const folder = mkdtempSync(join(tmpdir(), 'basisu-'));
    try {
      const input = join(folder, 'in.png');
      const output = join(folder, 'out.ktx2');
      writeFileSync(input, bytes);
      execFileSync(command, basisuArgs(input, output, kind), { stdio: 'ignore' });
      return new Uint8Array(readFileSync(output));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };
