import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractCssUrls, scanPerformance } from '../../src/core/sniff.ts';

test('extractCssUrls finds quoted, unquoted and data URLs', () => {
  const css = `
    .a { background: url("a.png"); }
    .b { background-image: url('images/b.jpg'); }
    .c { background: url(  c.webp  ); }
    .d { background: url(data:image/png;base64,AAAA); }
    .e { mask: url(#mask); }
  `;
  assert.deepEqual(extractCssUrls(css), [
    'a.png',
    'images/b.jpg',
    'c.webp',
    'data:image/png;base64,AAAA',
    '#mask',
  ]);
});

test('extractCssUrls handles empty input', () => {
  assert.deepEqual(extractCssUrls(''), []);
  assert.deepEqual(extractCssUrls('color: red'), []);
});

function entry(
  name: string,
  initiatorType: string,
  decodedBodySize = 0,
  encodedBodySize = 0,
  transferSize = 0,
): PerformanceResourceTiming {
  return {
    name,
    initiatorType,
    decodedBodySize,
    encodedBodySize,
    transferSize,
  } as unknown as PerformanceResourceTiming;
}

test('scanPerformance keeps media resources and real sizes', () => {
  const results = scanPerformance([
    entry('https://cdn.test/a.png', 'img', 2048, 1024, 1300),
    entry('https://cdn.test/b.jpg', 'img', 0, 800, 900),
    entry('https://cdn.test/c.webp', 'img', 0, 0, 500),
    entry('https://cdn.test/video.mp4', 'video', 0, 0, 0),
    entry('https://cdn.test/song.mp3', 'audio', 4096),
    entry('https://cdn.test/extensionless', 'fetch'),
    entry('https://cdn.test/app.js', 'script'),
    entry('https://cdn.test/style.css', 'link'),
    entry('data:image/png;base64,AAAA', 'img'),
  ]);

  const byUrl = new Map(results.map((item) => [item.url, item]));
  assert.equal(byUrl.get('https://cdn.test/a.png')?.size, 2048);
  assert.equal(byUrl.get('https://cdn.test/b.jpg')?.size, 800);
  assert.equal(byUrl.get('https://cdn.test/c.webp')?.size, -1);
  assert.equal(byUrl.get('https://cdn.test/video.mp4')?.kind, 'video');
  assert.equal(byUrl.get('https://cdn.test/video.mp4')?.size, -1);
  assert.equal(byUrl.get('https://cdn.test/song.mp3')?.kind, 'audio');
  assert.equal(byUrl.get('https://cdn.test/song.mp3')?.size, 4096);
  assert.equal(byUrl.has('https://cdn.test/extensionless'), false);
  assert.equal(byUrl.has('https://cdn.test/app.js'), false);
  assert.equal(byUrl.has('https://cdn.test/style.css'), false);
  assert.equal(byUrl.has('data:image/png;base64,AAAA'), false);
});

test('scanPerformance classifies media by extension even for unknown initiators', () => {
  const results = scanPerformance([entry('https://cdn.test/hero.avif', 'other', 1234)]);
  assert.equal(results.length, 1);
  assert.equal(results[0]?.kind, 'image');
  assert.equal(results[0]?.size, 1234);
  assert.equal(results[0]?.source, 'network');
});
