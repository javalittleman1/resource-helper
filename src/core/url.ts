import {
  extensionFromMime,
  kindFromExtension,
  kindFromMime,
  normalizeExtension,
} from './classify.ts';
import type { ResourceKind } from './types.ts';

/** Skip pathologically large embedded payloads to keep the panel responsive. */
export const MAX_DATA_URL_LENGTH = 8 * 1024 * 1024;

export interface DataResource {
  url: string;
  mime: string;
  kind: ResourceKind;
  ext: string;
  /** Approximate decoded payload size in bytes, `-1` when it cannot be derived. */
  size: number;
}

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

/**
 * Recognise base64 or URL-encoded `data:` media URIs.
 * Only image, video and audio MIME types are accepted, and very large payloads
 * are ignored so one embedded file cannot freeze the panel.
 */
export function parseDataResourceUrl(raw: string | null | undefined): DataResource | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!/^data:/i.test(value) || value.length > MAX_DATA_URL_LENGTH) return null;

  const comma = value.indexOf(',');
  if (comma < 0) return null;

  const metadata = value.slice(5, comma);
  const mime = metadata.split(';')[0]?.trim().toLowerCase() ?? '';
  const kind = kindFromMime(mime);
  if (!kind) return null;

  const payload = value.slice(comma + 1);
  if (!payload) return null;

  let size = -1;
  if (/;base64(?:;|$)/i.test(metadata)) {
    const characters = payload.replace(/[\s=]/g, '').length;
    if (characters > 0) size = Math.floor((characters * 3) / 4);
  } else {
    try {
      size = new TextEncoder().encode(decodeURIComponent(payload)).length;
    } catch {
      size = -1;
    }
  }

  return {
    url: value,
    mime,
    kind,
    ext: extensionFromMime(mime),
    size,
  };
}

const FORMAT_HINT_KEYS = [
  'format',
  'fm',
  'ext',
  'extension',
  'type',
  'f',
  'output',
  'outputformat',
  'imgformat',
  'imageformat',
  'mime',
  'content-type',
] as const;

const NESTED_URL_KEYS = [
  'url',
  'u',
  'src',
  'source',
  'image',
  'img',
  'href',
  'target',
  'path',
  'file',
  'remote',
] as const;

/** Media formats we are willing to pick out of transformation strings. */
const FORMAT_TOKENS = [
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'png',
  'apng',
  'gif',
  'webp',
  'avif',
  'svg',
  'svgz',
  'bmp',
  'ico',
  'tif',
  'tiff',
  'heic',
  'heif',
  'jxl',
  'mp4',
  'webm',
  'ogv',
  'mov',
  'mkv',
  'mp3',
  'wav',
  'ogg',
  'opus',
  'm4a',
  'aac',
  'flac',
] as const;

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function extensionFromSegment(segment: string): string {
  const match = /\.([a-z0-9]{1,10})(?:[!@;,_~:].*)?$/i.exec(segment);
  if (!match?.[1]) return '';
  const extension = normalizeExtension(match[1]);
  // Image CDNs often append dimensions, e.g. `image.800x600`; do not treat
  // the numeric tail as a file extension.
  if (!extension || /^\d+$/.test(extension)) return '';
  return extension;
}

function extensionFromHint(value: string | null | undefined): string {
  if (!value) return '';
  const text = value.trim();
  if (!text) return '';

  const fromMime = extensionFromMime(text);
  if (fromMime) return fromMime;

  const direct = normalizeExtension(text);
  if (direct && kindFromExtension(direct)) return direct;

  for (const token of FORMAT_TOKENS) {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${token}(?:$|[^a-z0-9])`, 'i');
    if (pattern.test(text)) return normalizeExtension(token);
  }

  return '';
}

/** Extension from a URL path, MIME-like query hints and common proxy URLs. */
export function extensionFromUrl(url: string, depth = 0): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }

  // An explicit `format=webp`/`fm=jpg`/`type=image/webp` hint describes the
  // returned representation, so it takes precedence over the source path.
  for (const key of FORMAT_HINT_KEYS) {
    const hinted = extensionFromHint(parsed.searchParams.get(key));
    if (hinted) return hinted;
  }

  // Image optimizers and proxies put the real URL in a query parameter,
  // e.g. `/_next/image?url=%2Fphoto.webp&w=640`.
  if (depth < 2) {
    for (const key of NESTED_URL_KEYS) {
      const nested = parsed.searchParams.get(key);
      if (!nested) continue;
      const candidate = nested.startsWith('//')
        ? `${parsed.protocol}${nested}`
        : new URL(nested, parsed.origin).href;
      const nestedExtension = extensionFromUrl(candidate, depth + 1);
      if (nestedExtension) return nestedExtension;
    }
  }

  const segments = parsed.pathname.split('/').filter(Boolean).map(decodeSegment);
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const extension = extensionFromSegment(segments[index]!);
    if (!extension) continue;
    const isLast = index === segments.length - 1;
    // Earlier segments usually hold the real name in `/photo.webp/800x600`.
    if (isLast || kindFromExtension(extension)) return extension;
  }

  // Qiniu/OSS style transformations: `imageMogr2/format/webp`,
  // `image/format,webp`, `imageView2/2/w/800/format/webp`.
  const fromSearch = extensionFromHint(parsed.search);
  if (fromSearch) return fromSearch;

  return '';
}

/**
 * Resolve an extension from a declared MIME type first, then the URL.
 * `source type="image/webp"` is often more accurate than a `.jpg` URL that a
 * CDN rewrites on the fly.
 */
export function extensionForResource(
  url: string,
  mime?: string | null,
): string {
  return extensionFromMime(mime) || (/^data:/i.test(url) ? '' : extensionFromUrl(url));
}

/** Human readable file name used by copy formats. */
export function fileNameFromUrl(url: string): string {
  if (/^data:/i.test(url)) {
    const mime = /^data:([^;,]+)/i.exec(url)?.[1]?.toLowerCase() ?? '';
    const major = mime.split('/')[0] || 'file';
    const subtype = mime.split('/')[1]?.split('+')[0] ?? '';
    return `embedded-${major}${subtype ? `.${subtype}` : ''}`;
  }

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
