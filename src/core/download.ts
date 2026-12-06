import type { ResourceItem, ResourceKind } from './types.ts';
import { fileNameFromUrl, parseDataResourceUrl } from './url.ts';

export const MAX_ZIP_FILES = 200;
export const MAX_ZIP_BYTES = 1024 * 1024 * 1024;
export const ZIP_FILE_NAME = '资源助手-打包下载.zip';
export const RETRY_ZIP_FILE_NAME = '资源助手-失败重试.zip';
export const FAILURE_REPORT_NAME = '下载失败清单.txt';
export const FAILURE_EXPORT_NAME = '资源助手-下载失败清单.txt';

export interface DownloadFailure {
  item: ResourceItem;
  name: string;
  reason: string;
  at: number;
}

export function classifyDownloadError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const http = /^HTTP\s+(\d+)/i.exec(message);
  if (http?.[1]) {
    const status = Number(http[1]);
    if (status === 403) return '服务器拒绝访问（HTTP 403，可能有防盗链）';
    if (status === 404) return '文件不存在（HTTP 404）';
    return `服务器返回 HTTP ${status}`;
  }
  if (/timed out|timeout|Network error|Failed to fetch|fetch failed/i.test(message)) {
    return '网络请求失败或超时';
  }
  if (/Unsupported data URL|InvalidCharacterError|atob|decode/i.test(message)) {
    return '内嵌 data URL 无法解码';
  }
  if (/GM_download/i.test(message)) return '浏览器下载失败或已取消';
  if (/Empty binary/i.test(message)) return '服务器返回空内容';
  return `下载失败${message ? `：${message.slice(0, 120)}` : ''}`;
}

/** Human-readable failure report used by the ZIP and the export action. */
export function buildFailureReport(failures: readonly DownloadFailure[]): string {
  return failures
    .map((failure, index) => {
      const url = /^data:/i.test(failure.item.url)
        ? '内嵌 data URL（内容不导出）'
        : failure.item.url;
      return `${index + 1}. ${failure.name}\n${url}\n原因：${failure.reason}\n`;
    })
    .join('\n');
}

export const DOWNLOAD_UNSUPPORTED_MESSAGE =
  '该类型不支持下载，请复制链接到下载软件或其它下载工具中下载。';
export const DOWNLOAD_LIMIT_MESSAGE =
  '文件数超过200个或者总大小超过1GB，请使用“批量下载”或者单个“下载”。';
export const DOWNLOAD_EMPTY_MESSAGE = '请先勾选要下载的图片。';
export const DOWNLOAD_BUSY_MESSAGE = '正在下载中，请稍候…';

const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function sanitizeDownloadName(name: string): string {
  let cleaned = name
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 160);

  if (!cleaned || cleaned === '.' || cleaned === '..') cleaned = 'image';
  if (RESERVED_NAMES.test(cleaned)) cleaned = `_${cleaned}`;
  return cleaned;
}

/** Filename used for a single download and as the ZIP entry name. */
export function buildDownloadName(item: ResourceItem): string {
  let name = sanitizeDownloadName(fileNameFromUrl(item.url));
  const extension = item.ext.toLowerCase();
  const hasExtension = /\.[a-z0-9]{1,10}$/i.test(name);

  if (extension && (!hasExtension || !name.toLowerCase().endsWith(`.${extension}`))) {
    name += `.${extension}`;
  }

  return name;
}

function numberedName(name: string, index: number): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)} (${index})${name.slice(dot)}` : `${name} (${index})`;
}

/** Add an optional extension folder and make the entry name unique. */
export function uniqueZipName(
  item: ResourceItem,
  byType: boolean,
  used: Set<string>,
): string {
  const base = buildDownloadName(item);
  const folder = byType ? `${sanitizeDownloadName(item.ext || 'unknown')}/` : '';
  let candidate = `${folder}${base}`;
  let index = 1;

  while (used.has(candidate.toLowerCase())) {
    candidate = `${folder}${numberedName(base, index)}`;
    index += 1;
  }

  used.add(candidate.toLowerCase());
  return candidate;
}

export function packageBlockReason(
  kind: ResourceKind,
  count: number,
  totalSize: number,
  running: boolean,
): string {
  if (kind !== 'image') return DOWNLOAD_UNSUPPORTED_MESSAGE;
  if (running) return DOWNLOAD_BUSY_MESSAGE;
  if (count <= 0) return DOWNLOAD_EMPTY_MESSAGE;
  if (count > MAX_ZIP_FILES || totalSize > MAX_ZIP_BYTES) return DOWNLOAD_LIMIT_MESSAGE;
  return '';
}

export function batchBlockReason(
  kind: ResourceKind,
  count: number,
  running: boolean,
): string {
  if (kind !== 'image') return DOWNLOAD_UNSUPPORTED_MESSAGE;
  if (running) return DOWNLOAD_BUSY_MESSAGE;
  if (count <= 0) return DOWNLOAD_EMPTY_MESSAGE;
  return '';
}

interface DecodedDataUrl {
  bytes: Uint8Array;
  mime: string;
  ext: string;
}

export function decodeDataUrlBytes(url: string): DecodedDataUrl {
  const info = parseDataResourceUrl(url);
  if (!info) throw new Error('Unsupported data URL');

  const comma = url.indexOf(',');
  const metadata = url.slice(5, comma);
  const payload = url.slice(comma + 1);

  if (/;base64(?:;|$)/i.test(metadata)) {
    const binary = atob(payload.replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return { bytes, mime: info.mime, ext: info.ext };
  }

  return {
    bytes: new TextEncoder().encode(decodeURIComponent(payload)),
    mime: info.mime,
    ext: info.ext,
  };
}

interface GmResponse {
  status: number;
  response: unknown;
}

interface GmRequest {
  method: 'GET';
  url: string;
  responseType: string;
  timeout: number;
  onload: (response: GmResponse) => void;
  onerror: () => void;
  ontimeout: () => void;
}

interface GmApi {
  GM_xmlhttpRequest?: (request: GmRequest) => void;
  GM_download?: (details: {
    url: string;
    name: string;
    saveAs?: boolean;
    onload?: () => void;
    onerror?: () => void;
    ontimeout?: () => void;
  }) => void;
}

function bytesFromResponse(response: unknown): Uint8Array | null {
  if (response instanceof ArrayBuffer) return new Uint8Array(response);
  if (ArrayBuffer.isView(response)) {
    return new Uint8Array(response.buffer, response.byteOffset, response.byteLength);
  }
  if (typeof response === 'string') return new TextEncoder().encode(response);
  return null;
}

/** Fetch binary bytes through GM_xmlhttpRequest when possible, then fetch. */
export async function fetchResourceBytes(url: string, timeout = 60_000): Promise<Uint8Array> {
  if (/^data:/i.test(url)) return decodeDataUrlBytes(url).bytes;

  const gm = globalThis as unknown as GmApi;
  if (typeof gm.GM_xmlhttpRequest === 'function') {
    return new Promise<Uint8Array>((resolve, reject) => {
      try {
        gm.GM_xmlhttpRequest?.({
          method: 'GET',
          url,
          responseType: 'arraybuffer',
          timeout,
          onload: (response) => {
            if (response.status < 200 || response.status >= 300) {
              reject(new Error(`HTTP ${response.status}`));
              return;
            }
            const bytes = bytesFromResponse(response.response);
            if (bytes) resolve(bytes);
            else reject(new Error('Empty binary response'));
          },
          onerror: () => reject(new Error('Network error')),
          ontimeout: () => reject(new Error('Request timed out')),
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Save a Blob through a temporary anchor element. */
export function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  (document.body ?? document.documentElement).appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}

/** Download one image, preferring GM_download for cross-origin resources. */
export async function downloadItem(item: ResourceItem): Promise<void> {
  if (item.kind !== 'image') throw new Error(DOWNLOAD_UNSUPPORTED_MESSAGE);
  const filename = buildDownloadName(item);

  if (/^data:/i.test(item.url)) {
    const decoded = decodeDataUrlBytes(item.url);
    downloadBlob(
      new Blob([decoded.bytes as unknown as BlobPart], {
        type: decoded.mime || 'application/octet-stream',
      }),
      filename,
    );
    return;
  }

  const gm = globalThis as unknown as GmApi;
  if (typeof gm.GM_download === 'function') {
    try {
      await new Promise<void>((resolve, reject) => {
        gm.GM_download?.({
          url: item.url,
          name: filename,
          saveAs: false,
          onload: () => resolve(),
          onerror: () => reject(new Error('GM_download failed')),
          ontimeout: () => reject(new Error('Download timed out')),
        });
      });
      return;
    } catch {
      // Fall back to fetching the bytes and saving a Blob.
    }
  }

  const bytes = await fetchResourceBytes(item.url);
  downloadBlob(
    new Blob([bytes as unknown as BlobPart], {
      type: item.mime || 'application/octet-stream',
    }),
    filename,
  );
}
