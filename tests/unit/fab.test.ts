import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampFabPosition } from '../../src/core/fab.ts';

test('clampFabPosition keeps a dragged button inside the viewport', () => {
  assert.deepEqual(clampFabPosition(100, 200, 1440, 900), { x: 100, y: 200 });
  assert.deepEqual(clampFabPosition(-50, -20, 1440, 900), { x: 8, y: 8 });
  assert.deepEqual(clampFabPosition(5000, 5000, 1440, 900), { x: 1368, y: 828 });
});

test('clampFabPosition rounds fractional positions', () => {
  assert.deepEqual(clampFabPosition(120.6, 200.2, 1440, 900), { x: 121, y: 200 });
});

test('clampFabPosition stays at the margin on very small viewports', () => {
  assert.deepEqual(clampFabPosition(100, 100, 40, 30), { x: 8, y: 8 });
});

test('clampFabPosition respects custom size and margin', () => {
  assert.deepEqual(clampFabPosition(500, 500, 400, 300, 50, 12), { x: 338, y: 238 });
});
