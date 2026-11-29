import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCopyText,
  escapeHtml,
  formatBytes,
  formatNumber,
  parseContentLength,
  parseContentRangeTotal,
} from '../../src/core/format.ts';
import type { ResourceItem } from '../../src/core/types.ts';

const base: ResourceItem = {
  url: 'https://example.com/a.png',
  kind: 'image',
  ext: 'png',
  mime: '',
  size: 100,
  source: 'dom',
  selected: true,
  discoveredAt: 0,
};

const items: ResourceItem[] = [
  base,
  {
    ...base,
    url: 'https://example.com/b.pdf?x=1&y=2',
    kind: 'link',
    ext: 'pdf',
    size: -1,
  },
];

test('formatBytes handles units and unknown sizes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(1024 * 1024), '1 MB');
  assert.equal(formatBytes(120 * 1024 * 1024), '120 MB');
  assert.equal(formatBytes(1024 ** 3), '1 GB');
  assert.equal(formatBytes(-1), '未知');
  assert.equal(formatBytes(undefined), '未知');
  assert.equal(formatBytes(Number.NaN), '未知');
});

test('formatNumber uses grouped digits', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(1234567), '1,234,567');
});

test('copy formats serialise URLs correctly', () => {
  assert.equal(
    buildCopyText(items, 'text'),
    'https://example.com/a.png\nhttps://example.com/b.pdf?x=1&y=2',
  );

  const markdown = buildCopyText(items, 'markdown');
  assert.equal(markdown, '![a.png](https://example.com/a.png)\n- [b.pdf](https://example.com/b.pdf?x=1&y=2)');

  const html = buildCopyText(items, 'html');
  assert.ok(html.includes('<img src="https://example.com/a.png" alt="a.png">'));
  assert.ok(html.includes('<a href="https://example.com/b.pdf?x=1&amp;y=2"'));

  const json = JSON.parse(buildCopyText(items, 'json')) as unknown[];
  assert.equal(json.length, 2);
  assert.deepEqual(json[0], {
    url: 'https://example.com/a.png',
    kind: 'image',
    type: 'png',
    size: 100,
  });
  assert.deepEqual(json[1], {
    url: 'https://example.com/b.pdf?x=1&y=2',
    kind: 'link',
    type: 'pdf',
    size: null,
  });
});

test('escapeHtml escapes markup characters', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('content length and range headers are parsed', () => {
  assert.equal(parseContentLength('2048'), 2048);
  assert.equal(parseContentLength(' 0 '), -1);
  assert.equal(parseContentLength('nope'), -1);
  assert.equal(parseContentRangeTotal('bytes 0-0/98765'), 98765);
  assert.equal(parseContentRangeTotal('bytes 0-0/*'), -1);
  assert.equal(parseContentRangeTotal(null), -1);
});
