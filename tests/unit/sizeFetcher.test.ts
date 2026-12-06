import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fetchMetadata,
  fetchSize,
  hasSizeFetcher,
  parseResponseHeader,
} from '../../src/core/sizeFetcher.ts';

test('parseResponseHeader is case-insensitive and trims values', () => {
  const headers = 'HTTP/1.1 200 OK\r\nContent-Length: 12345\r\ncontent-type: image/png\r\n\r\n';
  assert.equal(parseResponseHeader(headers, 'content-length'), '12345');
  assert.equal(parseResponseHeader(headers, 'Content-Type'), 'image/png');
  assert.equal(parseResponseHeader(headers, 'missing'), null);
  assert.equal(parseResponseHeader(undefined, 'content-length'), null);
  assert.equal(parseResponseHeader('', 'content-length'), null);
});

test('hasSizeFetcher is false without GM_xmlhttpRequest', () => {
  assert.equal(hasSizeFetcher(), false);
});

test('fetchSize reads Content-Length from a HEAD response', async () => {
  const methods: string[] = [];
  (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest = (details: {
    method: string;
    onload: (response: { status: number; responseHeaders: string }) => void;
  }) => {
    methods.push(details.method);
    queueMicrotask(() =>
      details.onload({ status: 200, responseHeaders: 'Content-Length: 2048\r\nContent-Type: image/png' }),
    );
    return { abort() {} };
  };

  try {
    assert.equal(hasSizeFetcher(), true);
    assert.equal(await fetchSize('https://cdn.test/a.png'), 2048);
    assert.deepEqual(methods, ['HEAD']);
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest;
  }
});

test('fetchSize falls back to a ranged GET and aborts after headers', async () => {
  let aborted = false;
  const methods: string[] = [];
  (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest = (details: {
    method: string;
    onload: (response: { status: number; responseHeaders: string }) => void;
    onreadystatechange: (response: {
      readyState: number;
      status: number;
      responseHeaders: string;
    }) => void;
  }) => {
    methods.push(details.method);
    if (details.method === 'HEAD') {
      queueMicrotask(() => details.onload({ status: 405, responseHeaders: '' }));
    } else {
      queueMicrotask(() =>
        details.onreadystatechange({
          readyState: 2,
          status: 206,
          responseHeaders: 'Content-Range: bytes 0-0/98765',
        }),
      );
    }
    return {
      abort() {
        aborted = true;
      },
    };
  };

  try {
    assert.equal(await fetchSize('https://cdn.test/video.mp4'), 98765);
    assert.deepEqual(methods, ['HEAD', 'GET']);
    assert.equal(aborted, true);
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest;
  }
});

test('fetchMetadata also returns the Content-Type MIME type', async () => {
  (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest = (details: {
    method: string;
    onload: (response: { status: number; responseHeaders: string }) => void;
  }) => {
    queueMicrotask(() =>
      details.onload({
        status: 200,
        responseHeaders:
          'Content-Length: 4096\r\nContent-Type: image/webp; charset=binary',
      }),
    );
    return { abort() {} };
  };

  try {
    const metadata = await fetchMetadata('https://cdn.test/image');
    assert.equal(metadata.size, 4096);
    assert.equal(metadata.mime, 'image/webp');
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest;
  }
});

test('fetchMetadata keeps Content-Type when HEAD has no length', async () => {
  (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest = (details: {
    method: string;
    onload: (response: { status: number; responseHeaders: string }) => void;
  }) => {
    queueMicrotask(() =>
      details.onload({
        status: 200,
        responseHeaders: 'Content-Type: image/avif',
      }),
    );
    return { abort() {} };
  };

  try {
    const metadata = await fetchMetadata('https://cdn.test/image');
    assert.equal(metadata.size, -1);
    assert.equal(metadata.mime, 'image/avif');
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).GM_xmlhttpRequest;
  }
});

test('fetchSize returns -1 when GM_xmlhttpRequest is unavailable', async () => {
  assert.equal(await fetchSize('https://cdn.test/a.png'), -1);
});
