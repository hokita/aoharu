import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkChunks, eagerChunks, readChunks } from './chunks.ts';

const SNOW_CHUNK_LIMIT_BYTES = 200 * 1024;
const distDir = process.argv[2] ?? 'dist';

const eager = eagerChunks(readFileSync(join(distDir, 'index.html'), 'utf8'));
const { problems, report } = checkChunks(readChunks(distDir), eager, SNOW_CHUNK_LIMIT_BYTES);
for (const line of report) console.log(line);
for (const line of problems) console.error(line);
process.exit(problems.length === 0 ? 0 : 1);
