import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const directory = resolve(process.argv[2] ?? 'tests/unit');
const files = readdirSync(directory)
  .filter((file) => file.endsWith('.test.ts'))
  .sort();

if (files.length === 0) {
  console.error(`No test files found in ${directory}`);
  process.exit(1);
}

for (const file of files) {
  await import(pathToFileURL(join(directory, file)).href);
}
