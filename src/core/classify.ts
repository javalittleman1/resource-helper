import type { ResourceKind } from './types.ts';

export const IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'pjpeg',
  'png',
  'apng',
  'gif',
  'webp',
  'avif',
  'svg',
  'svgz',
  'bmp',
  'ico',
  'cur',
  'tif',
  'tiff',
  'heic',
  'heif',
  'jxl',
] as const;

export const VIDEO_EXTENSIONS = [
  'mp4',
  'm4v',
  'webm',
  'ogv',
  'mov',
  'qt',
  'mkv',
  'avi',
  'wmv',
  'flv',
  'f4v',
  'mpg',
  'mpeg',
  'mpe',
  'm2v',
  '3gp',
  '3g2',
  'ts',
  'm2ts',
  'mts',
  'm3u8',
  'mpd',
] as const;

export const AUDIO_EXTENSIONS = [
  'mp3',
  'wav',
  'wave',
  'ogg',
  'oga',
  'opus',
  'm4a',
  'aac',
  'flac',
  'alac',
  'wma',
  'aiff',
  'aif',
  'au',
  'mid',
  'midi',
  'amr',
  'ape',
  'mka',
] as const;

const IMAGE_SET = new Set<string>(IMAGE_EXTENSIONS);
const VIDEO_SET = new Set<string>(VIDEO_EXTENSIONS);
const AUDIO_SET = new Set<string>(AUDIO_EXTENSIONS);

/** Extensions that commonly share different spellings, normalised for grouping. */
const EXT_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  jfif: 'jpg',
  pjpeg: 'jpg',
  tif: 'tiff',
  svgz: 'svg',
  wave: 'wav',
  oga: 'ogg',
  mpeg: 'mpg',
  mpe: 'mpg',
  qt: 'mov',
  midi: 'mid',
  heif: 'heic',
  aif: 'aiff',
  m2ts: 'mts',
};

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/x-png': 'png',
  'image/apng': 'apng',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/x-webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/tiff': 'tiff',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'image/jxl': 'jxl',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/x-msvideo': 'avi',
  'video/x-flv': 'flv',
  'video/mpeg': 'mpg',
  'video/3gpp': '3gp',
  'video/mp2t': 'ts',
  'application/vnd.apple.mpegurl': 'm3u8',
  'application/x-mpegurl': 'm3u8',
  'application/dash+xml': 'mpd',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/x-ms-wma': 'wma',
  'audio/aiff': 'aiff',
  'audio/midi': 'mid',
  'audio/x-midi': 'mid',
};

/** Normalise a raw extension (may include a dot, upper-case, query noise). */
export function normalizeExtension(raw: string | null | undefined): string {
  if (!raw) return '';
  let ext = raw.trim().toLowerCase();
  if (ext.startsWith('.')) ext = ext.slice(1);
  const match = /^[a-z0-9]{1,10}$/.exec(ext);
  if (!match) return '';
  return EXT_ALIASES[ext] ?? ext;
}

export function kindFromExtension(ext: string): ResourceKind | null {
  const value = normalizeExtension(ext);
  if (!value) return null;
  if (IMAGE_SET.has(value)) return 'image';
  if (VIDEO_SET.has(value)) return 'video';
  if (AUDIO_SET.has(value)) return 'audio';
  return null;
}

export function kindFromMime(mime: string | null | undefined): ResourceKind | null {
  if (!mime) return null;
  const value = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!value) return null;
  if (value.startsWith('image/')) return 'image';
  if (value.startsWith('video/')) return 'video';
  if (value.startsWith('audio/')) return 'audio';
  return null;
}

export function extensionFromMime(mime: string | null | undefined): string {
  if (!mime) return '';
  const value = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  return MIME_EXTENSIONS[value] ?? '';
}

export function kindLabel(kind: ResourceKind): string {
  switch (kind) {
    case 'image':
      return '图片';
    case 'video':
      return '视频';
    case 'audio':
      return '音频';
    default:
      return '链接';
  }
}

/** Best-effort kind for a URL, falling back to `link`. */
export function kindForUrl(ext: string, mime?: string | null): ResourceKind {
  return kindFromMime(mime) ?? kindFromExtension(ext) ?? 'link';
}
