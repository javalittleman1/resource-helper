import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extensionFromMime,
  kindForUrl,
  kindFromExtension,
  kindFromMime,
  kindLabel,
  normalizeExtension,
} from '../../src/core/classify.ts';

test('kindFromExtension classifies media extensions', () => {
  assert.equal(kindFromExtension('png'), 'image');
  assert.equal(kindFromExtension('.SVG'), 'image');
  assert.equal(kindFromExtension('mp4'), 'video');
  assert.equal(kindFromExtension('m3u8'), 'video');
  assert.equal(kindFromExtension('mp3'), 'audio');
  assert.equal(kindFromExtension('flac'), 'audio');
  assert.equal(kindFromExtension('html'), null);
  assert.equal(kindFromExtension(''), null);
});

test('normalizeExtension lowercases and resolves aliases', () => {
  assert.equal(normalizeExtension('.JPEG'), 'jpg');
  assert.equal(normalizeExtension('tif'), 'tiff');
  assert.equal(normalizeExtension('wave'), 'wav');
  assert.equal(normalizeExtension('mpeg'), 'mpg');
  assert.equal(normalizeExtension('not an ext'), '');
  assert.equal(normalizeExtension(null), '');
});

test('kindFromMime and extensionFromMime', () => {
  assert.equal(kindFromMime('image/svg+xml'), 'image');
  assert.equal(kindFromMime('video/mp4; codecs="avc1"'), 'video');
  assert.equal(kindFromMime('audio/ogg'), 'audio');
  assert.equal(kindFromMime('text/html'), null);
  assert.equal(kindFromMime(''), null);
  assert.equal(extensionFromMime('image/jpeg'), 'jpg');
  assert.equal(extensionFromMime('image/jpg'), 'jpg');
  assert.equal(extensionFromMime('image/x-webp'), 'webp');
  assert.equal(extensionFromMime('video/webm'), 'webm');
  assert.equal(extensionFromMime('application/octet-stream'), '');
});

test('kindForUrl falls back to link', () => {
  assert.equal(kindForUrl('jpg'), 'image');
  assert.equal(kindForUrl('', 'video/mp4'), 'video');
  assert.equal(kindForUrl('pdf'), 'link');
});

test('kindLabel is localised', () => {
  assert.equal(kindLabel('image'), '图片');
  assert.equal(kindLabel('video'), '视频');
  assert.equal(kindLabel('audio'), '音频');
  assert.equal(kindLabel('link'), '链接');
});
