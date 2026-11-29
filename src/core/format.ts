import type { CopyFormat, ResourceItem } from './types.ts';
import { fileNameFromUrl } from './url.ts';

/** Format a byte count, `-1` means "unknown". */
export function formatBytes(size: number | null | undefined): string {
  if (size === null || size === undefined || size < 0 || !Number.isFinite(size)) return '未知';
  if (size < 1024) return `${Math.round(size)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = size / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const rounded = value >= 100 ? value.toFixed(0) : value.toFixed(1).replace(/\.0$/, '');
  return `${rounded} ${units[unitIndex]}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type CopyItem = Pick<ResourceItem, 'url' | 'kind' | 'ext' | 'size' | 'mime'>;

/** Serialise selected resources into the requested copy format. */
export function buildCopyText(items: CopyItem[], format: CopyFormat): string {
  if (format === 'json') {
    return JSON.stringify(
      items.map((item) => ({
        url: item.url,
        kind: item.kind,
        type: item.ext || item.mime || null,
        size: item.size > 0 ? item.size : null,
      })),
      null,
      2,
    );
  }

  if (format === 'markdown') {
    return items
      .map((item) => {
        const name = fileNameFromUrl(item.url).replace(/[[\]]/g, '\\$&');
        return item.kind === 'image' ? `![${name}](${item.url})` : `- [${name}](${item.url})`;
      })
      .join('\n');
  }

  if (format === 'html') {
    return items
      .map((item) => {
        if (item.kind === 'image') {
          return `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(fileNameFromUrl(item.url))}">`;
        }
        return `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
          fileNameFromUrl(item.url),
        )}</a>`;
      })
      .join('\n');
  }

  return items.map((item) => item.url).join('\n');
}

/** Parse the total size out of a `Content-Range` header (`bytes 0-0/1234`). */
export function parseContentRangeTotal(value: string | null | undefined): number {
  if (!value) return -1;
  const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(value);
  if (!match?.[1]) return -1;
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? total : -1;
}

/** Parse a `Content-Length` header into a byte count. */
export function parseContentLength(value: string | null | undefined): number {
  if (!value) return -1;
  const total = Number(value.trim());
  return Number.isFinite(total) && total > 0 ? total : -1;
}
