import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOWNLOAD_BUSY_MESSAGE,
  DOWNLOAD_EMPTY_MESSAGE,
  DOWNLOAD_LIMIT_MESSAGE,
  DOWNLOAD_UNSUPPORTED_MESSAGE,
  MAX_ZIP_BYTES,
  MAX_ZIP_FILES,
  ZIP_FILE_NAME,
  batchBlockReason,
  buildDownloadName,
  decodeDataUrlBytes,
  fetchResourceBytes,
  packageBlockReason,
  sanitizeDownloadName,
  uniqueZipName,
} from '../../src/core/download.ts';
import type { ResourceItem } from '../../src/core/types.ts';

function image(overrides: Partial<ResourceItem> = {}): ResourceItem {
  return {
    url: 'https://cdn.test/photo.png',
    kind: 'image',
    ext: 'png',
    mime: 'image/png',
    size: 100,
    source: 'dom',
    selected: true,
    discoveredAt: 0,
    ...overrides,
  };
}

test('sanitizeDownloadName removes unsafe characters and reserved names', () => {
  assert.equal(sanitizeDownloadName('a/b\\c?.png'), 'a_b_c_.png');
  assert.equal(sanitizeDownloadName('  name.  '), 'name');
  assert.equal(sanitizeDownloadName('..'), 'image');
  assert.equal(sanitizeDownloadName('CON.png'), '_CON.png');
  assert.equal(sanitizeDownloadName(''), 'image');
});

test('buildDownloadName derives a safe filename with an extension', () => {
  assert.equal(buildDownloadName(image({ url: 'https://cdn.test/photo.php' })), 'photo.php.png');
  assert.equal(buildDownloadName(image({ url: 'https://cdn.test/photo' })), 'photo.png');
  assert.equal(
    buildDownloadName(image({ url: 'data:image/png;base64,AAAA', ext: 'png' })),
    'embedded-image.png',
  );
  assert.equal(
    buildDownloadName(image({ url: 'https://cdn.test/archive.tar.gz', ext: 'gz' })),
    'archive.tar.gz',
  );
});

test('uniqueZipName groups by extension and de-duplicates names', () => {
  const used = new Set<string>();
  assert.equal(uniqueZipName(image(), true, used), 'png/photo.png');
  assert.equal(uniqueZipName(image(), true, used), 'png/photo (1).png');
  assert.equal(
    uniqueZipName(image({ url: 'https://cdn.test/photo.jpeg', ext: 'jpeg' }), true, used),
    'jpeg/photo.jpeg',
  );
  assert.equal(uniqueZipName(image({ ext: '' }), true, used), 'unknown/photo.png');
  assert.equal(uniqueZipName(image({ url: 'https://cdn.test/other.png' }), false, used), 'other.png');
});

test('package and batch reasons follow the requested limits', () => {
  assert.equal(packageBlockReason('video', 1, 0, false), DOWNLOAD_UNSUPPORTED_MESSAGE);
  assert.equal(packageBlockReason('image', 0, 0, false), DOWNLOAD_EMPTY_MESSAGE);
  assert.equal(
    packageBlockReason('image', MAX_ZIP_FILES + 1, 0, false),
    DOWNLOAD_LIMIT_MESSAGE,
  );
  assert.equal(
    packageBlockReason('image', 1, MAX_ZIP_BYTES + 1, false),
    DOWNLOAD_LIMIT_MESSAGE,
  );
  assert.equal(packageBlockReason('image', MAX_ZIP_FILES, MAX_ZIP_BYTES, false), '');
  assert.equal(packageBlockReason('image', 1, 100, true), DOWNLOAD_BUSY_MESSAGE);
  assert.equal(batchBlockReason('link', 1, false), DOWNLOAD_UNSUPPORTED_MESSAGE);
  assert.equal(batchBlockReason('image', 0, false), DOWNLOAD_EMPTY_MESSAGE);
  assert.equal(batchBlockReason('image', MAX_ZIP_FILES + 1, false), '');
  assert.equal(batchBlockReason('image', 1, true), DOWNLOAD_BUSY_MESSAGE);
});

test('ZIP file name is fixed', () => {
  assert.equal(ZIP_FILE_NAME, '资源助手-打包下载.zip');
});

test('decodeDataUrlBytes handles base64 and URL-encoded media', () => {
  const base64 = decodeDataUrlBytes('data:image/png;base64,AAAA');
  assert.deepEqual([...base64.bytes], [0, 0, 0]);
  assert.equal(base64.mime, 'image/png');

  const svg = decodeDataUrlBytes('data:image/svg+xml,%3Csvg%2F%3E');
  assert.equal(new TextDecoder().decode(svg.bytes), '<svg/>');
  assert.equal(svg.ext, 'svg');
});

test('fetchResourceBytes decodes data URLs without network access', async () => {
  const bytes = await fetchResourceBytes('data:image/png;base64,AAAA');
  assert.deepEqual([...bytes], [0, 0, 0]);
});
