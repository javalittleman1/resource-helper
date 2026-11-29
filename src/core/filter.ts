import type {
  ExtensionStat,
  FilterState,
  MatchMode,
  ResourceItem,
  SortState,
} from './types.ts';

export interface UrlMatcher {
  test: (url: string) => boolean;
  /** Human readable error for invalid regular expressions. */
  error: string;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Compile the URL keyword/regex filter. Invalid regexes match everything. */
export function compileUrlMatcher(
  keyword: string,
  mode: MatchMode,
  caseSensitive: boolean,
): UrlMatcher {
  const needle = keyword.trim();
  if (!needle) return { test: () => true, error: '' };

  if (mode === 'regex') {
    try {
      const regex = new RegExp(needle, caseSensitive ? '' : 'i');
      return { test: (url: string) => regex.test(url), error: '' };
    } catch (error) {
      return {
        test: () => true,
        error: `正则表达式无效：${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  const haystack = caseSensitive ? needle : needle.toLowerCase();
  return {
    test: (url: string) => (caseSensitive ? url : url.toLowerCase()).includes(haystack),
    error: '',
  };
}

export function isSizeAccepted(
  size: number,
  minSize: number,
  hideUnknownSize: boolean,
): boolean {
  if (size < 0) return !hideUnknownSize;
  return minSize <= 0 || size >= minSize;
}

/** Apply the URL and size filters to a list of resources. */
export function filterItems(
  items: readonly ResourceItem[],
  filter: FilterState,
  matcher?: UrlMatcher,
): ResourceItem[] {
  const match = matcher ?? compileUrlMatcher(filter.keyword, filter.mode, filter.caseSensitive);
  return items.filter(
    (item) =>
      match.test(item.url) && isSizeAccepted(item.size, filter.minSize, filter.hideUnknownSize),
  );
}

/** Per-extension counts for the chip row. */
export function extensionStats(
  items: readonly ResourceItem[],
  filteredItems: readonly ResourceItem[],
): ExtensionStat[] {
  const allowed = new Set(filteredItems.map((item) => item.url));
  const stats = new Map<string, ExtensionStat>();

  for (const item of items) {
    let stat = stats.get(item.ext);
    if (!stat) {
      stat = {
        ext: item.ext,
        label: item.ext || '未知',
        count: 0,
        selected: 0,
        total: 0,
      };
      stats.set(item.ext, stat);
    }
    stat.total += 1;
    if (allowed.has(item.url)) {
      stat.count += 1;
      if (item.selected) stat.selected += 1;
    }
  }

  return [...stats.values()].sort((a, b) => {
    if (!a.ext) return 1;
    if (!b.ext) return -1;
    return b.total - a.total || collator.compare(a.ext, b.ext);
  });
}

function compareUrl(a: ResourceItem, b: ResourceItem): number {
  return collator.compare(a.url, b.url);
}

/** Sort a copy of the list; resources with an unknown size always go last. */
export function sortItems(items: readonly ResourceItem[], sort: SortState): ResourceItem[] {
  const direction = sort.dir === 'asc' ? 1 : -1;
  const sorted = [...items];

  sorted.sort((a, b) => {
    if (sort.key === 'size') {
      if (a.size < 0 && b.size < 0) return compareUrl(a, b);
      if (a.size < 0) return 1;
      if (b.size < 0) return -1;
      return (a.size - b.size) * direction || compareUrl(a, b);
    }

    if (sort.key === 'type') {
      if (!a.ext && b.ext) return 1;
      if (a.ext && !b.ext) return -1;
      const byType = collator.compare(a.ext, b.ext) * direction;
      if (byType !== 0) return byType;
      return compareUrl(a, b);
    }

    return compareUrl(a, b) * direction;
  });

  return sorted;
}

export function maxKnownSize(items: readonly ResourceItem[]): number {
  let max = 0;
  for (const item of items) {
    if (item.size > max) max = item.size;
  }
  return max;
}

export function countSelected(items: readonly ResourceItem[]): number {
  let total = 0;
  for (const item of items) {
    if (item.selected) total += 1;
  }
  return total;
}

/** Toggle every item of one extension, ignoring the current filter. */
export function setExtensionSelection(
  items: readonly ResourceItem[],
  ext: string,
  selected: boolean,
): void {
  for (const item of items) {
    if (item.ext === ext) item.selected = selected;
  }
}

export function setListSelection(items: readonly ResourceItem[], selected: boolean): void {
  for (const item of items) item.selected = selected;
}

export function invertListSelection(items: readonly ResourceItem[]): void {
  for (const item of items) item.selected = !item.selected;
}

/** Absolute size value used by the range input. */
export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
