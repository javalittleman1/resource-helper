import { parseContentLength, parseContentRangeTotal } from './format.ts';
import type { ResourceItem } from './types.ts';

interface GmResponse {
  status: number;
  responseHeaders: string;
}

interface GmStateResponse extends GmResponse {
  readyState: number;
}

interface GmRequest {
  method: 'GET' | 'HEAD';
  url: string;
  headers?: Record<string, string>;
  timeout?: number;
  onload?: (response: GmResponse) => void;
  onreadystatechange?: (response: GmStateResponse) => void;
  onerror?: () => void;
  ontimeout?: () => void;
  onabort?: () => void;
}

interface GmRequestHandle {
  abort?: () => void;
}

interface GmXhr {
  GM_xmlhttpRequest?: (details: GmRequest) => GmRequestHandle | void;
}

let activeRun = 0;

export function cancelSizeFetch(): void {
  activeRun += 1;
}

export function hasSizeFetcher(): boolean {
  return typeof (globalThis as unknown as GmXhr).GM_xmlhttpRequest === 'function';
}

/** Read a header value out of GM_xmlhttpRequest's raw response header block. */
export function parseResponseHeader(
  headers: string | null | undefined,
  name: string,
): string | null {
  if (!headers) return null;
  const wanted = name.toLowerCase();
  for (const line of headers.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator <= 0) continue;
    if (line.slice(0, separator).trim().toLowerCase() === wanted) {
      return line.slice(separator + 1).trim();
    }
  }
  return null;
}

function request(details: GmRequest): Promise<GmResponse | null> {
  const gm = globalThis as unknown as GmXhr;
  if (typeof gm.GM_xmlhttpRequest !== 'function') return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (response: GmResponse | null): void => {
      if (settled) return;
      settled = true;
      resolve(response);
    };

    try {
      gm.GM_xmlhttpRequest?.({
        ...details,
        timeout: details.timeout ?? 12000,
        onload: (response) => finish(response),
        onerror: () => finish(null),
        ontimeout: () => finish(null),
        onabort: () => finish(null),
      });
    } catch {
      finish(null);
    }
  });
}

/**
 * GET only far enough to read the response headers, then abort.
 * Prevents servers that ignore `Range` from downloading an entire video.
 */
function requestHeaders(details: GmRequest): Promise<GmResponse | null> {
  const gm = globalThis as unknown as GmXhr;
  if (typeof gm.GM_xmlhttpRequest !== 'function') return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    let handle: GmRequestHandle | void;

    const finish = (response: GmResponse | null): void => {
      if (settled) return;
      settled = true;
      resolve(response);
    };

    try {
      handle = gm.GM_xmlhttpRequest?.({
        ...details,
        timeout: details.timeout ?? 12000,
        onreadystatechange: (response) => {
          if (response.readyState !== 2) return;
          finish({ status: response.status, responseHeaders: response.responseHeaders });
          try {
            handle?.abort?.();
          } catch {
            /* already completed */
          }
        },
        onload: (response) => finish(response),
        onerror: () => finish(null),
        ontimeout: () => finish(null),
        onabort: () => finish(null),
      });
    } catch {
      finish(null);
    }
  });
}

/** Ask the server for a single resource's metadata (HEAD, with a ranged GET fallback). */
export interface ResourceMetadata {
  size: number;
  /** Content-Type without parameters, lower-case; empty when unavailable. */
  mime: string;
}

function mimeFromHeaders(headers: string | null | undefined): string {
  return (
    parseResponseHeader(headers, 'content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
  );
}

export async function fetchMetadata(url: string): Promise<ResourceMetadata> {
  let mime = '';
  const head = await request({ method: 'HEAD', url });
  if (head && head.status >= 200 && head.status < 400) {
    mime = mimeFromHeaders(head.responseHeaders);
    const length = parseContentLength(parseResponseHeader(head.responseHeaders, 'content-length'));
    if (length > 0) return { size: length, mime };
  }

  const ranged = await requestHeaders({
    method: 'GET',
    url,
    headers: { Range: 'bytes=0-0' },
  });
  if (!ranged) return { size: -1, mime };

  const finalMime = mime || mimeFromHeaders(ranged.responseHeaders);
  const fromRange = parseContentRangeTotal(
    parseResponseHeader(ranged.responseHeaders, 'content-range'),
  );
  if (fromRange > 0) return { size: fromRange, mime: finalMime };

  if (ranged.status >= 200 && ranged.status < 300) {
    return {
      size: parseContentLength(parseResponseHeader(ranged.responseHeaders, 'content-length')),
      mime: finalMime,
    };
  }

  return { size: -1, mime: finalMime };
}

/** Backwards-compatible size-only helper. */
export async function fetchSize(url: string): Promise<number> {
  return (await fetchMetadata(url)).size;
}

export interface SizeFetchOptions {
  concurrency?: number;
  limit?: number;
  onProgress?: (done: number, total: number) => void;
  onSize?: (item: ResourceItem, size: number) => void;
  onMeta?: (item: ResourceItem, metadata: ResourceMetadata) => void;
}

/**
 * Fill in missing sizes and unknown types with limited concurrency.
 * Returns the number of resources whose metadata was resolved.
 */
export async function fetchMissingSizes(
  targets: readonly ResourceItem[],
  options: SizeFetchOptions = {},
): Promise<number> {
  if (!hasSizeFetcher()) return 0;

  const run = ++activeRun;
  const queue = targets
    .filter((item) => item.size < 0 || !item.ext)
    .slice(0, options.limit ?? 400);
  const total = queue.length;
  if (total === 0) return 0;

  const concurrency = Math.max(1, Math.min(8, options.concurrency ?? 4));
  let cursor = 0;
  let done = 0;
  let resolved = 0;

  const worker = async (): Promise<void> => {
    while (run === activeRun) {
      const index = cursor;
      cursor += 1;
      if (index >= queue.length) return;
      const item = queue[index];
      if (!item) return;

      const metadata = await fetchMetadata(item.url);
      done += 1;
      if (run !== activeRun) return;
      if (metadata.size > 0 || metadata.mime) {
        resolved += 1;
        options.onMeta?.(item, metadata);
        if (metadata.size > 0) options.onSize?.(item, metadata.size);
      }
      options.onProgress?.(done, total);
    }
  };

  options.onProgress?.(0, total);
  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
  return resolved;
}
