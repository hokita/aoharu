import { overLimit, sourceFiles } from './fileSize.ts';

const [maxArg, ...folders] = process.argv.slice(2);
const max = Number(maxArg);
if (!Number.isInteger(max) || max < 1 || folders.length === 0) {
  console.error('usage: checkFileSize.ts <max-lines> <folder>...');
  process.exit(2);
}

const oversize = overLimit(sourceFiles(folders), max);
for (const { path, lines } of oversize) console.error(`${path}: ${lines} lines (max ${max})`);
process.exit(oversize.length === 0 ? 0 : 1);
