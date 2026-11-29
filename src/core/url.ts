import { normalizeExtension } from './classify.ts';

const SKIPPED_PROTOCOLS = [
  'data:',
  'blob:',
  'javascript:',
  'mailto:',
  'tel:',
  'about:',
  'chrome:',
  'chrome-extension:',
  'edge:',
  'file:',
  'ftp:',
];

/**
 * Resolve a raw URL against a base and only keep http(s) resources.
 * Fragments are dropped so the same resource is not listed twice.
 */
export function toAbsoluteUrl(raw: string | null | undefined, base?: string): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('#')) return null;
  const lower = value.toLowerCase();
  if (SKIPPED_PROTOCOLS.some((protocol) => lower.startsWith(protocol))) return null;

  try {
    const fallbackBase =
      base ??
      (typeof globalThis.location !== 'undefined' ? globalThis.location.href : 'http://localhost/');
    const url = new URL(value, fallbackBase);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** Extension from a URL path, falling back to common query parameter hints. */
export function extensionFromUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }

  let segment = parsed.pathname.split('/').pop() ?? '';
  try {
    segment = decodeURIComponent(segment);
  } catch {
    /* keep the encoded form */
  }

  const extensionMatch = /\.([a-z0-9]{1,10})$/i.exec(segment);
  if (extensionMatch?.[1]) return normalizeExtension(extensionMatch[1]);

  // Image CDNs often encode the format in the query string.
  for (const key of ['format', 'fm', 'ext', 'type', 'f']) {
    const hinted = parsed.searchParams.get(key);
    if (!hinted) continue;
    const normalised = normalizeExtension(hinted);
    if (normalised) return normalised;
  }

  return '';
}

/** Human readable file name used by copy formats. */
export function fileNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean).pop();
    if (!segment) return parsed.hostname || url;
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  } catch {
    return url;
  }
}

/** Parse a `srcset` attribute into candidate URLs. */
export function parseSrcset(srcset: string | null | undefined): string[] {
  if (!srcset) return [];
  const urls: string[] = [];
  let index = 0;

  while (index < srcset.length) {
    while (index < srcset.length && /[\s,]/.test(srcset[index] ?? '')) index += 1;
    if (index >= srcset.length) break;

    const start = index;
    const isDataUrl = srcset.slice(index, index + 5).toLowerCase() === 'data:';
    while (index < srcset.length) {
      const char = srcset[index] ?? '';
      if (isDataUrl ? /\s/.test(char) : /[\s,]/.test(char)) break;
      index += 1;
    }

    const url = srcset.slice(start, index).trim();
    // Skip the descriptor (e.g. `2x`, `640w`) up to the next comma.
    while (index < srcset.length && srcset[index] !== ',') index += 1;
    index += 1;

    if (url && !url.startsWith('data:') && !url.startsWith('blob:')) urls.push(url);
  }

  return urls;
}

/** True for absolute http(s) URLs. */
export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/** Shorten a URL for compact labels while keeping both ends visible. */
export function shortenUrl(url: string, maxLength = 80): string {
  if (url.length <= maxLength) return url;
  const head = Math.ceil((maxLength - 1) / 2);
  const tail = Math.floor((maxLength - 1) / 2);
  return `${url.slice(0, head)}…${url.slice(-tail)}`;
}
