import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const versionSource = readFileSync(new URL('../src/version.ts', import.meta.url), 'utf8');
const versionMatch = /export const VERSION = '([^']+)'/.exec(versionSource);
const sourceVersion = versionMatch?.[1] ?? '(missing)';

if (pkg.version !== sourceVersion) {
  console.error(
    `Version mismatch: package.json is ${pkg.version} but src/version.ts is ${sourceVersion}.`,
  );
  process.exit(1);
}

const tag = (process.argv[2] ?? '').trim().replace(/^v/, '');
if (tag && tag !== pkg.version) {
  console.error(
    `Tag v${tag} does not match package.json version ${pkg.version}. ` +
      'Bump the version first, then tag the release.',
  );
  process.exit(1);
}

console.log(`Version check passed: v${pkg.version}${tag ? ` (tag v${tag})` : ''}`);
