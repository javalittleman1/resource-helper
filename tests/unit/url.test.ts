import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extensionFromUrl,
  fileNameFromUrl,
  isHttpUrl,
  parseSrcset,
  shortenUrl,
  toAbsoluteUrl,
} from '../../src/core/url.ts';

test('toAbsoluteUrl resolves relative URLs and strips fragments', () => {
  assert.equal(
    toAbsoluteUrl('/img/a.png#frag', 'https://example.com/page/'),
    'https://example.com/img/a.png',
  );
  assert.equal(
    toAbsoluteUrl('https://cdn.example.com/a.png#x', 'https://example.com/'),
    'https://cdn.example.com/a.png',
  );
  assert.equal(toAbsoluteUrl('//cdn.example.com/a.png', 'https://example.com/'), 'https://cdn.example.com/a.png');
});

test('toAbsoluteUrl rejects non-http resources', () => {
  for (const value of [
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'blob:https://example.com/123',
    'mailto:test@example.com',
    'tel:123',
    'about:blank',
    '#section',
    '',
    null,
    undefined,
  ]) {
    assert.equal(toAbsoluteUrl(value, 'https://example.com/'), null, String(value));
  }
});

test('extensionFromUrl handles paths, casing, queries and aliases', () => {
  assert.equal(extensionFromUrl('https://example.com/a/b/photo.JPEG'), 'jpg');
  assert.equal(extensionFromUrl('https://example.com/img/foo.png?x=1'), 'png');
  assert.equal(extensionFromUrl('https://example.com/img/foo.tar.gz'), 'gz');
  assert.equal(extensionFromUrl('https://cdn.example.com/image?format=webp'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.example.com/image?fm=jpg&w=800'), 'jpg');
  assert.equal(extensionFromUrl('https://example.com/page/about'), '');
  assert.equal(extensionFromUrl('https://example.com/dir.v2/file'), '');
  assert.equal(extensionFromUrl('not a url'), '');
});

test('parseSrcset extracts candidate URLs', () => {
  assert.deepEqual(parseSrcset('a.png 1x, b.png 2x, https://x.test/c.png 3x'), [
    'a.png',
    'b.png',
    'https://x.test/c.png',
  ]);
  assert.deepEqual(parseSrcset('data:image/png;base64,AAAA 1x, real.png 2x'), ['real.png']);
  assert.deepEqual(parseSrcset(null), []);
});

test('fileNameFromUrl decodes the last path segment', () => {
  assert.equal(fileNameFromUrl('https://example.com/a/%E4%B8%AD%E6%96%87.png'), '中文.png');
  assert.equal(fileNameFromUrl('https://example.com/'), 'example.com');
  assert.equal(fileNameFromUrl('https://example.com/a/b/file.mp4?x=1'), 'file.mp4');
});

test('isHttpUrl only accepts http(s)', () => {
  assert.equal(isHttpUrl('https://example.com'), true);
  assert.equal(isHttpUrl('http://example.com'), true);
  assert.equal(isHttpUrl('ftp://example.com'), false);
});

test('shortenUrl keeps both ends', () => {
  const url = 'https://example.com/' + 'a'.repeat(100);
  const result = shortenUrl(url, 40);
  assert.equal(result.length, 40);
  assert.ok(result.startsWith('https://example.com/'));
  assert.ok(result.includes('…'));
  assert.equal(shortenUrl('short', 40), 'short');
});
