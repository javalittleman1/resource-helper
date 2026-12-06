import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOWNLOAD_BUSY_MESSAGE,
  DOWNLOAD_EMPTY_MESSAGE,
  DOWNLOAD_LIMIT_MESSAGE,
  DOWNLOAD_UNSUPPORTED_MESSAGE,
  FAILURE_REPORT_NAME,
  MAX_ZIP_BYTES,
  MAX_ZIP_FILES,
  RETRY_ZIP_FILE_NAME,
  ZIP_FILE_NAME,
  batchBlockReason,
  buildDownloadName,
  buildFailureReport,
  classifyDownloadError,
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

test('ZIP limits are 200 files and 1GB', () => {
  assert.equal(MAX_ZIP_FILES, 200);
  assert.equal(MAX_ZIP_BYTES, 1024 * 1024 * 1024);
  assert.match(DOWNLOAD_LIMIT_MESSAGE, /200个/);
  assert.match(DOWNLOAD_LIMIT_MESSAGE, /1GB/);
});

test('ZIP file name is fixed', () => {
  assert.equal(ZIP_FILE_NAME, '资源助手-打包下载.zip');
  assert.equal(RETRY_ZIP_FILE_NAME, '资源助手-失败重试.zip');
  assert.equal(FAILURE_REPORT_NAME, '下载失败清单.txt');
});

test('classifyDownloadError produces actionable reasons', () => {
  assert.equal(
    classifyDownloadError(new Error('HTTP 403')),
    '服务器拒绝访问（HTTP 403，可能有防盗链）',
  );
  assert.equal(classifyDownloadError(new Error('HTTP 404')), '文件不存在（HTTP 404）');
  assert.equal(classifyDownloadError(new Error('HTTP 500')), '服务器返回 HTTP 500');
  assert.equal(classifyDownloadError(new Error('Request timed out')), '网络请求失败或超时');
  assert.equal(
    classifyDownloadError(new Error('Unsupported data URL')),
    '内嵌 data URL 无法解码',
  );
  assert.equal(classifyDownloadError(new Error('GM_download failed')), '浏览器下载失败或已取消');
  assert.equal(classifyDownloadError(new Error('Empty binary response')), '服务器返回空内容');
  assert.match(classifyDownloadError(new Error('strange')), /strange/);
});

test('buildFailureReport lists names, URLs and reasons', () => {
  const report = buildFailureReport([
    {
      item: image({ url: 'https://cdn.test/a.png' }),
      name: 'a.png',
      reason: '网络请求失败或超时',
      at: 0,
    },
    {
      item: image({ url: 'data:image/png;base64,AAAA' }),
      name: 'embedded-image.png',
      reason: '内嵌 data URL 无法解码',
      at: 0,
    },
  ]);
  assert.match(report, /1\. a\.png/);
  assert.match(report, /https:\/\/cdn\.test\/a\.png/);
  assert.match(report, /网络请求失败或超时/);
  assert.match(report, /内嵌 data URL/);
  assert.doesNotMatch(report, /AAAA/);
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
