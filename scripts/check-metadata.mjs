import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const source = readFileSync(
  new URL('../dist/resource-helper.user.js', import.meta.url),
  'utf8',
);
const headerEnd = source.indexOf('==/UserScript==');
if (headerEnd < 0) {
  console.error('Built userscript has no UserScript metadata header.');
  process.exit(1);
}
const header = source.slice(0, headerEnd);
const read = (key) =>
  new RegExp(`^// @${key}\\s+(.+)$`, 'm').exec(header)?.[1]?.trim() ?? '';

const version = read('version');
if (version !== pkg.version) {
  console.error(`Built version ${version || '(missing)'} != package.json ${pkg.version}.`);
  process.exit(1);
}

const updateURL = read('updateURL');
const downloadURL = read('downloadURL');
const expectedUpdate = 'https://update.greasyfork.org/scripts/608091.meta.js';
const expectedDownload = 'https://update.greasyfork.org/scripts/608091.user.js';

if (updateURL !== expectedUpdate || downloadURL !== expectedDownload) {
  console.error(
    'Stable update metadata is missing or wrong:\n' +
      `  @updateURL:   ${updateURL || '(missing)'}\n` +
      `  @downloadURL: ${downloadURL || '(missing)'}`,
  );
  process.exit(1);
}

console.log(`Metadata check passed: v${version}, stable update URLs present.`);
