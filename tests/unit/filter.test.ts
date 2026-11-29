import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileUrlMatcher,
  countSelected,
  extensionStats,
  filterItems,
  invertListSelection,
  isSizeAccepted,
  maxKnownSize,
  setExtensionSelection,
  setListSelection,
  sortItems,
} from '../../src/core/filter.ts';
import type { FilterState, ResourceItem } from '../../src/core/types.ts';

let counter = 0;
function makeItem(overrides: Partial<ResourceItem> = {}): ResourceItem {
  counter += 1;
  return {
    url: `https://example.com/${counter}.jpg`,
    kind: 'image',
    ext: 'jpg',
    mime: '',
    size: 100,
    source: 'dom',
    selected: true,
    discoveredAt: 0,
    ...overrides,
  };
}

const emptyFilter: FilterState = {
  keyword: '',
  mode: 'contains',
  caseSensitive: false,
  minSize: 0,
  hideUnknownSize: false,
};

test('contains filter is case-insensitive by default', () => {
  const matcher = compileUrlMatcher('photo', 'contains', false);
  assert.equal(matcher.test('https://x/PHOTO.png'), true);
  assert.equal(matcher.test('https://x/other.png'), false);
  assert.equal(matcher.error, '');

  const sensitive = compileUrlMatcher('photo', 'contains', true);
  assert.equal(sensitive.test('https://x/PHOTO.png'), false);
});

test('regex filter supports flags and reports syntax errors', () => {
  const matcher = compileUrlMatcher('\\.(png|jpg)$', 'regex', false);
  assert.equal(matcher.test('https://x/a.PNG'), true);
  assert.equal(matcher.test('https://x/a.gif'), false);

  const broken = compileUrlMatcher('[', 'regex', false);
  assert.ok(broken.error.length > 0);
  assert.equal(broken.test('anything'), true);

  assert.equal(compileUrlMatcher('', 'regex', false).test('anything'), true);
});

test('size filter keeps unknown sizes visible by default', () => {
  assert.equal(isSizeAccepted(-1, 1000, false), true);
  assert.equal(isSizeAccepted(-1, 1000, true), false);
  assert.equal(isSizeAccepted(500, 1000, false), false);
  assert.equal(isSizeAccepted(1500, 1000, false), true);
  assert.equal(isSizeAccepted(500, 0, false), true);
});

test('filterItems combines URL and size filters', () => {
  const items = [
    makeItem({ url: 'https://x/a.png', size: 100 }),
    makeItem({ url: 'https://x/b.jpg', size: 5000 }),
    makeItem({ url: 'https://x/c.webp', size: -1 }),
  ];

  assert.equal(filterItems(items, emptyFilter).length, 3);

  const big = filterItems(items, { ...emptyFilter, minSize: 1000 });
  assert.deepEqual(big.map((item) => item.url), ['https://x/b.jpg', 'https://x/c.webp']);

  const bigOnly = filterItems(items, { ...emptyFilter, minSize: 1000, hideUnknownSize: true });
  assert.deepEqual(bigOnly.map((item) => item.url), ['https://x/b.jpg']);

  const matcher = compileUrlMatcher('png', 'contains', false);
  assert.deepEqual(
    filterItems(items, emptyFilter, matcher).map((item) => item.url),
    ['https://x/a.png'],
  );
});

test('extensionStats respects filtering and selection', () => {
  const a = makeItem({ url: 'https://x/a.jpg', ext: 'jpg', selected: true });
  const b = makeItem({ url: 'https://x/b.jpg', ext: 'jpg', selected: false });
  const c = makeItem({ url: 'https://x/c.jpg', ext: 'jpg', selected: true });
  const d = makeItem({ url: 'https://x/d.png', ext: 'png', selected: true });
  const e = makeItem({ url: 'https://x/e.gif', ext: '', selected: true });

  const stats = extensionStats([a, b, c, d, e], [a, b, d]);
  assert.deepEqual(stats, [
    { ext: 'jpg', label: 'jpg', count: 2, selected: 1, total: 3 },
    { ext: 'png', label: 'png', count: 1, selected: 1, total: 1 },
    { ext: '', label: '未知', count: 0, selected: 0, total: 1 },
  ]);
});

test('sortItems sorts by url, type and size', () => {
  const a = makeItem({ url: 'https://x/2.png', ext: 'png', size: 200 });
  const b = makeItem({ url: 'https://x/10.jpg', ext: 'jpg', size: 100 });
  const c = makeItem({ url: 'https://x/3.webp', ext: 'webp', size: -1 });
  const items = [a, b, c];

  assert.deepEqual(
    sortItems(items, { key: 'url', dir: 'asc' }).map((item) => item.url),
    ['https://x/2.png', 'https://x/3.webp', 'https://x/10.jpg'],
  );
  assert.deepEqual(
    sortItems(items, { key: 'size', dir: 'asc' }).map((item) => item.size),
    [100, 200, -1],
  );
  assert.deepEqual(
    sortItems(items, { key: 'size', dir: 'desc' }).map((item) => item.size),
    [200, 100, -1],
  );
  assert.deepEqual(
    sortItems(items, { key: 'type', dir: 'asc' }).map((item) => item.ext),
    ['jpg', 'png', 'webp'],
  );
});

test('unknown extensions always sort last', () => {
  const unknown = makeItem({ url: 'https://x/a', ext: '' });
  const jpg = makeItem({ url: 'https://x/b.jpg', ext: 'jpg' });
  assert.deepEqual(
    sortItems([unknown, jpg], { key: 'type', dir: 'desc' }).map((item) => item.ext),
    ['jpg', ''],
  );
});

test('selection helpers update items', () => {
  const items = [makeItem(), makeItem({ selected: false }), makeItem()];
  assert.equal(countSelected(items), 2);

  setListSelection(items, false);
  assert.equal(countSelected(items), 0);

  setListSelection(items, true);
  setExtensionSelection(items, 'jpg', false);
  assert.equal(countSelected(items), 0);

  invertListSelection(items);
  assert.equal(countSelected(items), 3);

  assert.equal(maxKnownSize(items), 100);
  assert.equal(maxKnownSize([]), 0);
});
