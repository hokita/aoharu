import { googleRuntimeRepository } from './runtime.ts';

const [production] = process.argv.slice(2);
if (production === undefined) {
  console.error('usage: runtime-repository.ts <production-version>');
  process.exit(2);
}

try {
  console.log(googleRuntimeRepository(production));
} catch (error) {
  console.error(`runtime-repository: ${(error as Error).message}`);
  process.exit(2);
}
