import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extensionFromUrl,
  extensionForResource,
  fileNameFromUrl,
  isHttpUrl,
  parseDataResourceUrl,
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

test('extensionFromUrl understands CDN suffixes, transformations and proxies', () => {
  assert.equal(extensionFromUrl('https://cdn.test/a/photo.webp!small'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/a/photo.webp@2x'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/a/photo.webp/800x600'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/a/photo.webp/'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/photo.jpg?format=webp'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/photo.webp?fm=jpg'), 'jpg');
  assert.equal(extensionFromUrl('https://cdn.test/image?type=image/webp'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/image?output=webp'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/image?x-oss-process=image/format,webp'), 'webp');
  assert.equal(extensionFromUrl('https://cdn.test/image?imageMogr2/format/webp'), 'webp');
  assert.equal(
    extensionFromUrl('https://cdn.test/_next/image?url=%2Fassets%2Fblue.svg&w=640'),
    'svg',
  );
  assert.equal(
    extensionFromUrl(
      'https://cdn.test/proxy?url=https%3A%2F%2Fcdn.test%2Fphoto.webp%3Fx%3D1',
    ),
    'webp',
  );
  assert.equal(
    extensionFromUrl('https://cdn.test/proxy?url=//cdn.test/photo.webp'),
    'webp',
  );
  assert.equal(extensionFromUrl('https://cdn.test/image?w=800&h=600'), '');
});

test('extensionForResource prefers an explicit MIME type over the URL', () => {
  assert.equal(extensionForResource('https://cdn.test/photo.jpg', 'image/webp'), 'webp');
  assert.equal(extensionForResource('https://cdn.test/photo.jpg'), 'jpg');
  assert.equal(extensionForResource('data:image/webp;base64,AAAA', 'image/webp'), 'webp');
  assert.equal(extensionForResource('https://cdn.test/image', 'image/avif'), 'avif');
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

test('parseDataResourceUrl recognises base64 and encoded media data URIs', () => {
  const png = parseDataResourceUrl('data:image/png;base64,AAAA');
  assert.deepEqual(png, {
    url: 'data:image/png;base64,AAAA',
    mime: 'image/png',
    kind: 'image',
    ext: 'png',
    size: 3,
  });

  const svg = parseDataResourceUrl('data:image/svg+xml,%3Csvg%20xmlns%3D%22x%22%2F%3E');
  assert.equal(svg?.kind, 'image');
  assert.equal(svg?.ext, 'svg');
  assert.ok((svg?.size ?? 0) > 0);

  const audio = parseDataResourceUrl('data:audio/mpeg;base64,AAAA');
  assert.equal(audio?.kind, 'audio');
  assert.equal(audio?.ext, 'mp3');

  assert.equal(parseDataResourceUrl('data:text/plain;base64,SGVsbG8='), null);
  assert.equal(parseDataResourceUrl('data:image/png;base64,'), null);
  assert.equal(parseDataResourceUrl('blob:https://example.com/123'), null);
  assert.equal(parseDataResourceUrl('https://example.com/a.png'), null);
});

test('fileNameFromUrl names embedded data resources', () => {
  assert.equal(fileNameFromUrl('data:image/png;base64,AAAA'), 'embedded-image.png');
  assert.equal(fileNameFromUrl('data:image/svg+xml,%3Csvg%2F%3E'), 'embedded-image.svg');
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
