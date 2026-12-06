import { kindFromExtension, kindFromMime } from './classify.ts';
import type { RawResource, ResourceKind } from './types.ts';
import {
  extensionFromUrl,
  parseDataResourceUrl,
  parseSrcset,
  toAbsoluteUrl,
} from './url.ts';

const IMAGE_LINK_RELS = new Set([
  'icon',
  'shortcut',
  'apple-touch-icon',
  'apple-touch-icon-precomposed',
  'mask-icon',
  'image_src',
]);

const MEDIA_ATTRS = ['src', 'data-src', 'data-original', 'data-lazy-src', 'data-lazy', 'data-url'];
const SRCSET_ATTRS = ['srcset', 'data-srcset'];
const IMAGE_META_SELECTORS = [
  'meta[property="og:image"]',
  'meta[property="og:image:url"]',
  'meta[property="og:image:secure_url"]',
  'meta[name="twitter:image"]',
  'meta[name="twitter:image:src"]',
  'meta[itemprop="image"]',
];

interface AddOptions {
  kind?: ResourceKind;
  mime?: string;
  source: RawResource['source'];
}

/** Extract every `url(...)` reference from a stylesheet snippet. */
export function extractCssUrls(cssText: string): string[] {
  const urls: string[] = [];
  const pattern = /url\(\s*(?:'([^']*)'|"([^"]*)"|([^)'"]*))\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cssText)) !== null) {
    const value = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!value || value.startsWith('blob:')) continue;
    urls.push(value);
  }
  return urls;
}

/** Scan a document for images, videos, audio files and links. */
export function scanDocument(doc: Document = document): RawResource[] {
  const found = new Map<string, RawResource>();
  const base = doc.baseURI;

  const add = (raw: string | null | undefined, options: AddOptions): void => {
    const value = raw?.trim();
    if (!value) return;

    if (/^data:/i.test(value)) {
      const data = parseDataResourceUrl(value);
      if (!data || found.has(data.url)) return;
      found.set(data.url, {
        url: data.url,
        kind: data.kind,
        mime: data.mime,
        size: data.size,
        source: options.source,
      });
      return;
    }

    const url = toAbsoluteUrl(value, base);
    if (!url) return;
    const ext = extensionFromUrl(url);
    const kind =
      options.kind ?? kindFromMime(options.mime) ?? kindFromExtension(ext) ?? 'link';
    const existing = found.get(url);
    if (existing) {
      if (existing.kind === 'link' && kind !== 'link') existing.kind = kind;
      if (!existing.mime && options.mime) existing.mime = options.mime;
      return;
    }
    found.set(url, {
      url,
      kind,
      mime: options.mime ?? '',
      source: options.source,
    });
  };

  const addSrcset = (value: string | null | undefined, options: AddOptions): void => {
    for (const url of parseSrcset(value)) add(url, options);
  };

  const readAttrs = (element: Element): void => {
    const tag = element.tagName.toLowerCase();
    if (tag === 'img' || tag === 'input') {
      for (const attr of MEDIA_ATTRS) add(element.getAttribute(attr), { kind: 'image', source: 'dom' });
      for (const attr of SRCSET_ATTRS) addSrcset(element.getAttribute(attr), { kind: 'image', source: 'dom' });
      return;
    }

    if (tag === 'video') {
      add(element.getAttribute('src'), { kind: 'video', source: 'dom' });
      add(element.getAttribute('poster'), { kind: 'image', source: 'dom' });
      for (const attr of SRCSET_ATTRS) addSrcset(element.getAttribute(attr), { kind: 'video', source: 'dom' });
      return;
    }

    if (tag === 'audio') {
      add(element.getAttribute('src'), { kind: 'audio', source: 'dom' });
      return;
    }

    if (tag === 'source') {
      const mime = element.getAttribute('type');
      const parent = element.parentElement?.tagName.toLowerCase();
      const kindHint = kindFromMime(mime) ?? (parent === 'video' ? 'video' : parent === 'picture' ? 'image' : undefined);
      add(element.getAttribute('src'), { kind: kindHint, mime: mime ?? undefined, source: 'dom' });
      addSrcset(element.getAttribute('srcset'), {
        kind: kindHint ?? 'image',
        mime: mime ?? undefined,
        source: 'dom',
      });
      return;
    }

    if (tag === 'a') {
      add(element.getAttribute('href'), { source: 'dom' });
      return;
    }

    if (tag === 'link') {
      const rel = element.getAttribute('rel')?.toLowerCase().split(/\s+/) ?? [];
      const as = element.getAttribute('as')?.toLowerCase();
      if (rel.some((value) => IMAGE_LINK_RELS.has(value))) {
        add(element.getAttribute('href'), { kind: 'image', source: 'dom' });
        return;
      }
      if (rel.includes('preload')) {
        const kind = as ? kindFromMime(`${as}/`) : undefined;
        add(element.getAttribute('href'), { kind: kind ?? undefined, source: 'dom' });
      }
      return;
    }

    if (tag === 'object' || tag === 'embed') {
      const mime = element.getAttribute('type') ?? undefined;
      add(element.getAttribute(tag === 'object' ? 'data' : 'src'), {
        mime,
        kind: kindFromMime(mime) ?? undefined,
        source: 'dom',
      });
      return;
    }

    if (tag === 'image') {
      add(element.getAttribute('href') ?? element.getAttribute('xlink:href'), {
        kind: 'image',
        source: 'dom',
      });
    }
  };

  const elements = doc.querySelectorAll(
    'img, video, audio, source, a[href], link[href], object[data], embed[src], input[type="image"], image',
  );
  for (const element of elements) readAttrs(element);

  for (const selector of IMAGE_META_SELECTORS) {
    for (const meta of doc.querySelectorAll(selector)) {
      add(meta.getAttribute('content'), { kind: 'image', source: 'dom' });
    }
  }

  for (const element of doc.querySelectorAll('[style*="url("]')) {
    for (const url of extractCssUrls(element.getAttribute('style') ?? '')) {
      add(url, { kind: 'image', source: 'css' });
    }
  }

  for (const style of doc.querySelectorAll('style')) {
    for (const url of extractCssUrls(style.textContent ?? '')) {
      add(url, { kind: 'image', source: 'css' });
    }
  }

  return [...found.values()];
}

/** Turn Resource Timing entries into sniffed resources (with real sizes). */
export function scanPerformance(
  entries: readonly PerformanceResourceTiming[],
): RawResource[] {
  const found = new Map<string, RawResource>();

  for (const entry of entries) {
    const url = toAbsoluteUrl(entry.name);
    if (!url) continue;

    const ext = extensionFromUrl(url);
    const initiator = (entry.initiatorType || '').toLowerCase();
    let kind: ResourceKind | null = null;
    if (initiator === 'img' || initiator === 'image' || initiator === 'imageset') kind = 'image';
    else if (initiator === 'video') kind = 'video';
    else if (initiator === 'audio') kind = 'audio';

    const extKind = kindFromExtension(ext);
    if (!kind) kind = extKind;
    if (!kind) continue; // skip scripts, stylesheets, XHR noise without a media extension

    const size =
      entry.decodedBodySize > 0
        ? entry.decodedBodySize
        : entry.encodedBodySize > 0
          ? entry.encodedBodySize
          : -1;

    found.set(url, { url, kind, mime: '', size, source: 'network' });
  }

  return [...found.values()];
}

export interface ResourceSnifferOptions {
  onResources: (resources: RawResource[]) => void;
  debounceMs?: number;
}

/** Watches the page and pushes sniffed resources to the store. */
export class ResourceSniffer {
  private readonly doc: Document;
  private readonly options: ResourceSnifferOptions;
  private observer: MutationObserver | null = null;
  private performanceObserver: PerformanceObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(doc: Document = document, options: ResourceSnifferOptions) {
    this.doc = doc;
    this.options = options;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.emit(scanDocument(this.doc));
    this.scanPerformance();

    const target = this.doc.documentElement;
    if (target && typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src', 'href', 'srcset', 'poster', 'style', 'data-src', 'data-srcset'],
      });
    }

    if (typeof PerformanceObserver !== 'undefined') {
      try {
        this.performanceObserver = new PerformanceObserver((list) => {
          this.emit(scanPerformance(list.getEntries() as PerformanceResourceTiming[]));
        });
        this.performanceObserver.observe({ type: 'resource', buffered: true });
      } catch {
        this.performanceObserver = null;
      }
    }
  }

  stop(): void {
    this.running = false;
    this.observer?.disconnect();
    this.observer = null;
    this.performanceObserver?.disconnect();
    this.performanceObserver = null;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** Force a full re-scan (used by the refresh button). */
  rescan(): void {
    if (!this.running) return;
    this.emit(scanDocument(this.doc));
    this.scanPerformance();
  }

  private scanPerformance(): void {
    if (typeof performance === 'undefined') return;
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    this.emit(scanPerformance(entries));
  }

  private schedule(): void {
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.rescan();
    }, this.options.debounceMs ?? 500);
  }

  private emit(resources: RawResource[]): void {
    if (resources.length > 0) this.options.onResources(resources);
  }
}
