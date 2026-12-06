import { computed, reactive, ref, watch } from 'vue';
import { copyText } from '../core/clipboard.ts';
import { extensionFromMime, kindFromExtension, kindFromMime } from '../core/classify.ts';
import {
  compileUrlMatcher,
  countSelected,
  extensionStats,
  invertListSelection,
  maxKnownSize,
  setExtensionSelection,
  setListSelection,
  sortItems,
} from '../core/filter.ts';
import { buildCopyText } from '../core/format.ts';
import {
  DOWNLOAD_BUSY_MESSAGE,
  DOWNLOAD_UNSUPPORTED_MESSAGE,
  ZIP_FILE_NAME,
  batchBlockReason,
  downloadBlob,
  downloadItem,
  fetchResourceBytes,
  packageBlockReason,
  uniqueZipName,
} from '../core/download.ts';
import { cancelSizeFetch, fetchMissingSizes, hasSizeFetcher } from '../core/sizeFetcher.ts';
import { ResourceSniffer } from '../core/sniff.ts';
import { loadStored, saveStored } from '../core/storage.ts';
import { createZip } from '../core/zip.ts';
import type {
  CopyFormat,
  FilterState,
  RawResource,
  ResourceItem,
  ResourceKind,
  SortKey,
  SortState,
} from '../core/types.ts';
import { extensionFromUrl } from '../core/url.ts';

export const KINDS: ResourceKind[] = ['image', 'video', 'audio', 'link'];

const DEFAULT_THUMB_SIZE = 160;
const MAX_ITEMS_PER_KIND = 5000;

const DEFAULT_SORTS: Record<ResourceKind, SortState> = {
  image: { key: 'url', dir: 'asc' },
  video: { key: 'url', dir: 'asc' },
  audio: { key: 'url', dir: 'asc' },
  link: { key: 'url', dir: 'asc' },
};

interface StoredSettings {
  thumbSize?: number;
  copyFormat?: CopyFormat;
  sorts?: Partial<Record<ResourceKind, SortState>>;
  fabPosition?: { x: number; y: number } | null;
  zipByType?: boolean;
}

function normalizeFabPosition(value: unknown): { x: number; y: number } | null {
  if (!value || typeof value !== 'object') return null;
  const position = value as Partial<{ x: number; y: number }>;
  if (
    typeof position.x !== 'number' ||
    !Number.isFinite(position.x) ||
    typeof position.y !== 'number' ||
    !Number.isFinite(position.y)
  ) {
    return null;
  }
  return { x: Math.round(position.x), y: Math.round(position.y) };
}

function loadSettings(): StoredSettings {
  const stored = loadStored<StoredSettings>('settings', {});
  return stored && typeof stored === 'object' ? stored : {};
}

function createSorts(saved: StoredSettings['sorts']): Record<ResourceKind, SortState> {
  const sorts = {} as Record<ResourceKind, SortState>;
  for (const kind of KINDS) {
    const value = saved?.[kind];
    const validKey = value?.key === 'url' || value?.key === 'type' || value?.key === 'size';
    const validDir = value?.dir === 'asc' || value?.dir === 'desc';
    sorts[kind] =
      validKey && validDir ? { key: value.key as SortKey, dir: value.dir as SortState['dir'] } : { ...DEFAULT_SORTS[kind] };
  }
  return sorts;
}

const saved = loadSettings();

const items = ref<ResourceItem[]>([]);
const index = new Map<string, ResourceItem>();
const itemCounts = new Map<ResourceKind, number>();
const extensionOverrides = new Map<string, boolean>();

const filter = reactive<FilterState>({
  keyword: '',
  mode: 'contains',
  caseSensitive: false,
  minSize: 0,
  hideUnknownSize: false,
});

const activeKind = ref<ResourceKind>('image');
const sorts = reactive<Record<ResourceKind, SortState>>(createSorts(saved.sorts));
const thumbSize = ref(
  typeof saved.thumbSize === 'number' && Number.isFinite(saved.thumbSize)
    ? Math.min(320, Math.max(80, saved.thumbSize))
    : DEFAULT_THUMB_SIZE,
);
const copyFormat = ref<CopyFormat>(
  saved.copyFormat === 'markdown' || saved.copyFormat === 'html' || saved.copyFormat === 'json'
    ? saved.copyFormat
    : 'text',
);
const fabPosition = ref<{ x: number; y: number } | null>(
  normalizeFabPosition(saved.fabPosition),
);
const zipByType = ref(saved.zipByType === true);
const downloadState = reactive<{
  running: boolean;
  mode: 'zip' | 'batch' | null;
  done: number;
  total: number;
}>({
  running: false,
  mode: null,
  done: 0,
  total: 0,
});

const isOpen = ref(false);
const truncated = ref(false);
const toast = ref<{ message: string; type: 'success' | 'error' | 'info'; id: number } | null>(null);
const sizeProgress = reactive({ running: false, done: 0, total: 0 });

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastId = 0;
let sniffer: ResourceSniffer | null = null;

function showToast(message: string, type: 'success' | 'error' | 'info' = 'success'): void {
  toastId += 1;
  toast.value = { message, type, id: toastId };
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = null;
    toastTimer = null;
  }, 2600);
}

function persistSettings(): void {
  const payload: StoredSettings = {
    thumbSize: thumbSize.value,
    copyFormat: copyFormat.value,
    sorts: { ...sorts },
    fabPosition: fabPosition.value,
    zipByType: zipByType.value,
  };
  saveStored('settings', payload);
}

watch([thumbSize, copyFormat, fabPosition, zipByType], persistSettings);

function setFabPosition(position: { x: number; y: number } | null): void {
  fabPosition.value = normalizeFabPosition(position);
}

function mergeResources(resources: RawResource[]): void {
  let hitLimit = false;
  for (const raw of resources) {
    const existing = index.get(raw.url);
    if (existing) {
      if (existing.size < 0 && typeof raw.size === 'number' && raw.size > 0) {
        existing.size = raw.size;
      }
      if (!existing.mime && raw.mime) existing.mime = raw.mime;
      if (existing.kind === 'link' && raw.kind && raw.kind !== 'link') {
        existing.kind = raw.kind;
      }
      continue;
    }

    const extFromUrl = /^data:/i.test(raw.url) ? '' : extensionFromUrl(raw.url);
    const ext = extFromUrl || extensionFromMime(raw.mime) || '';
    const kind =
      raw.kind ?? kindFromMime(raw.mime) ?? kindFromExtension(ext) ?? 'link';
    const count = itemCounts.get(kind) ?? 0;
    if (count >= MAX_ITEMS_PER_KIND) {
      if (!truncated.value) {
        truncated.value = true;
        hitLimit = true;
      }
      continue;
    }

    const overrideKey = `${kind}:${ext}`;
    const next: ResourceItem = {
      url: raw.url,
      kind,
      ext,
      mime: raw.mime ?? '',
      size: typeof raw.size === 'number' && raw.size > 0 ? raw.size : -1,
      source: raw.source,
      selected: extensionOverrides.get(overrideKey) ?? true,
      discoveredAt: Date.now(),
    };

    items.value.push(next);
    const stored = items.value[items.value.length - 1];
    if (!stored) continue;
    index.set(next.url, stored);
    itemCounts.set(kind, count + 1);
  }

  if (hitLimit) showToast('资源数量已达上限，仅保留前 5000 条/类', 'info');
}

const matcher = computed(() =>
  compileUrlMatcher(filter.keyword, filter.mode, filter.caseSensitive),
);
const filterError = computed(() => matcher.value.error);

const itemsByKind = computed<Record<ResourceKind, ResourceItem[]>>(() => {
  const groups: Record<ResourceKind, ResourceItem[]> = {
    image: [],
    video: [],
    audio: [],
    link: [],
  };
  for (const item of items.value) groups[item.kind].push(item);
  return groups;
});

const filteredByKind = computed<Record<ResourceKind, ResourceItem[]>>(() => {
  const groups: Record<ResourceKind, ResourceItem[]> = {
    image: [],
    video: [],
    audio: [],
    link: [],
  };
  const match = matcher.value;
  for (const item of items.value) {
    if (!match.test(item.url)) continue;
    if (item.size < 0) {
      if (filter.hideUnknownSize) continue;
    } else if (filter.minSize > 0 && item.size < filter.minSize) {
      continue;
    }
    groups[item.kind].push(item);
  }
  return groups;
});

const sortedByKind = computed<Record<ResourceKind, ResourceItem[]>>(() => {
  const groups = filteredByKind.value;
  return {
    image: sortItems(groups.image, sorts.image),
    video: sortItems(groups.video, sorts.video),
    audio: sortItems(groups.audio, sorts.audio),
    link: sortItems(groups.link, sorts.link),
  };
});

const currentAll = computed(() => itemsByKind.value[activeKind.value]);
const currentFiltered = computed(() => filteredByKind.value[activeKind.value]);
const currentSorted = computed(() => sortedByKind.value[activeKind.value]);
const selectedCurrent = computed(() => currentSorted.value.filter((item) => item.selected));
const selectedKnownSize = computed(() =>
  selectedCurrent.value.reduce((sum, item) => sum + (item.size > 0 ? item.size : 0), 0),
);

const stats = computed(() => {
  const filtered = currentFiltered.value;
  return {
    total: currentAll.value.length,
    filtered: filtered.length,
    selected: countSelected(filtered),
  };
});

const extensionStatsForActive = computed(() =>
  extensionStats(currentAll.value, currentFiltered.value),
);

const maxKnown = computed(() => maxKnownSize(currentAll.value));

const totalCount = computed(() => items.value.length);

const knownSizeCount = computed(() => currentFiltered.value.filter((item) => item.size > 0).length);

function ensureActiveTab(): void {
  if (currentAll.value.length > 0 || filter.keyword) return;
  const candidate = KINDS.find((kind) => itemsByKind.value[kind].length > 0);
  if (candidate) activeKind.value = candidate;
}

function openPanel(): void {
  sniffer?.rescan();
  ensureActiveTab();
  isOpen.value = true;
}

function closePanel(): void {
  isOpen.value = false;
}

function togglePanel(): void {
  if (isOpen.value) closePanel();
  else openPanel();
}

function setActiveKind(kind: ResourceKind): void {
  activeKind.value = kind;
}

function setSort(key: SortKey): void {
  const sort = sorts[activeKind.value];
  if (sort.key === key) {
    sort.dir = sort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    sort.key = key;
    sort.dir = key === 'size' ? 'desc' : 'asc';
  }
  persistSettings();
}

function setThumbSize(value: number): void {
  thumbSize.value = Math.min(320, Math.max(80, Math.round(value)));
}

function setCopyFormat(value: CopyFormat): void {
  copyFormat.value = value;
}

function toggleItem(item: ResourceItem): void {
  item.selected = !item.selected;
}

function toggleExtension(ext: string): void {
  const all = currentAll.value;
  const filtered = currentFiltered.value;
  const visible = filtered.filter((item) => item.ext === ext);
  const allVisibleSelected = visible.length > 0 && visible.every((item) => item.selected);
  const next = !allVisibleSelected;
  setExtensionSelection(all, ext, next);
  extensionOverrides.set(`${activeKind.value}:${ext}`, next);
}

function selectFiltered(value: boolean): void {
  setListSelection(currentFiltered.value, value);
}

function invertFiltered(): void {
  invertListSelection(currentFiltered.value);
}

async function copySelected(): Promise<number> {
  const selected = currentSorted.value.filter((item) => item.selected);
  if (selected.length === 0) {
    showToast('当前没有已勾选的资源', 'error');
    return 0;
  }

  const text = buildCopyText(selected, copyFormat.value);
  const ok = await copyText(text);
  if (ok) showToast(`已复制 ${selected.length} 条链接`, 'success');
  else showToast('复制失败，请检查浏览器剪贴板权限', 'error');
  return ok ? selected.length : 0;
}

function reset(): void {
  filter.keyword = '';
  filter.mode = 'contains';
  filter.caseSensitive = false;
  filter.minSize = 0;
  filter.hideUnknownSize = false;

  for (const item of items.value) item.selected = true;
  extensionOverrides.clear();

  for (const kind of KINDS) sorts[kind] = { ...DEFAULT_SORTS[kind] };
  thumbSize.value = DEFAULT_THUMB_SIZE;
  fabPosition.value = null;
  zipByType.value = false;

  cancelSizeFetch();
  sizeProgress.running = false;
  sizeProgress.done = 0;
  sizeProgress.total = 0;

  activeKind.value = 'image';
  ensureActiveTab();
  persistSettings();
  showToast('已重置全部筛选、勾选与排序', 'info');
}

async function fillSizes(): Promise<void> {
  if (!hasSizeFetcher()) {
    showToast('当前环境不支持 GM_xmlhttpRequest，无法补全大小', 'error');
    return;
  }
  if (sizeProgress.running) {
    cancelSizeFetch();
    sizeProgress.running = false;
    showToast('已取消大小补全', 'info');
    return;
  }

  const targets = currentFiltered.value.filter((item) => item.size < 0);
  if (targets.length === 0) {
    showToast('当前列表中所有资源都已有大小', 'info');
    return;
  }

  sizeProgress.running = true;
  sizeProgress.done = 0;
  sizeProgress.total = Math.min(targets.length, 400);

  try {
    const resolved = await fetchMissingSizes(targets, {
      concurrency: 4,
      limit: 400,
      onProgress: (done, total) => {
        sizeProgress.done = done;
        sizeProgress.total = total;
      },
      onSize: (item, size) => {
        item.size = size;
      },
    });
    showToast(`大小补全完成，更新 ${resolved} 条`, 'success');
  } finally {
    sizeProgress.running = false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadOne(item: ResourceItem): Promise<void> {
  if (item.kind !== 'image') {
    showToast(DOWNLOAD_UNSUPPORTED_MESSAGE, 'error');
    return;
  }
  if (downloadState.running) {
    showToast(DOWNLOAD_BUSY_MESSAGE, 'info');
    return;
  }

  try {
    await downloadItem(item);
    showToast('已开始下载', 'success');
  } catch {
    showToast('下载失败，请尝试复制链接后用下载工具保存', 'error');
  }
}

async function downloadPackage(): Promise<void> {
  const selected = selectedCurrent.value;
  const reason = packageBlockReason(
    activeKind.value,
    selected.length,
    selectedKnownSize.value,
    downloadState.running,
  );
  if (reason) {
    showToast(reason, 'error');
    return;
  }

  downloadState.running = true;
  downloadState.mode = 'zip';
  downloadState.done = 0;
  downloadState.total = selected.length;

  const entries: { name: string; data: Uint8Array }[] = [];
  const usedNames = new Set<string>();
  let failed = 0;

  try {
    for (const item of selected) {
      try {
        const data = await fetchResourceBytes(item.url);
        entries.push({ name: uniqueZipName(item, zipByType.value, usedNames), data });
      } catch {
        failed += 1;
      }
      downloadState.done += 1;
    }

    if (entries.length === 0) {
      showToast('打包失败：没有成功获取任何图片', 'error');
      return;
    }

    downloadBlob(createZip(entries), ZIP_FILE_NAME);
    showToast(
      `已打包 ${entries.length} 张图片${failed > 0 ? `，失败 ${failed} 张` : ''}`,
      failed > 0 ? 'info' : 'success',
    );
  } catch {
    showToast('打包下载失败，请尝试使用“批量下载”', 'error');
  } finally {
    downloadState.running = false;
    downloadState.mode = null;
  }
}

async function downloadBatch(): Promise<void> {
  const selected = selectedCurrent.value;
  const reason = batchBlockReason(
    activeKind.value,
    selected.length,
    downloadState.running,
  );
  if (reason) {
    showToast(reason, 'error');
    return;
  }

  downloadState.running = true;
  downloadState.mode = 'batch';
  downloadState.done = 0;
  downloadState.total = selected.length;

  let succeeded = 0;
  let failed = 0;

  try {
    for (const item of selected) {
      try {
        await downloadItem(item);
        succeeded += 1;
      } catch {
        failed += 1;
      }
      downloadState.done += 1;
      if (downloadState.done < downloadState.total) await sleep(350);
    }

    showToast(
      `已触发 ${succeeded} 个下载${failed > 0 ? `，失败 ${failed} 个` : ''}`,
      failed > 0 ? 'info' : 'success',
    );
  } finally {
    downloadState.running = false;
    downloadState.mode = null;
  }
}

function startSniffing(doc: Document = document): void {
  if (sniffer) return;
  sniffer = new ResourceSniffer(doc, { onResources: mergeResources });
  sniffer.start();
}

function stopSniffing(): void {
  sniffer?.stop();
  sniffer = null;
}

function refresh(): void {
  sniffer?.rescan();
  showToast('已重新嗅探当前页面', 'info');
}

export function useResourceStore() {
  return {
    items,
    filter,
    filterError,
    activeKind,
    sorts,
    thumbSize,
    copyFormat,
    fabPosition,
    zipByType,
    downloadState,
    isOpen,
    toast,
    sizeProgress,
    truncated,
    stats,
    totalCount,
    knownSizeCount,
    maxKnown,
    extensionStats: extensionStatsForActive,
    itemsByKind,
    filteredByKind,
    sortedByKind,
    currentSorted,
    selectedCurrent,
    selectedKnownSize,
    sizeFetcherAvailable: hasSizeFetcher,
    openPanel,
    closePanel,
    togglePanel,
    ensureActiveTab,
    setActiveKind,
    setSort,
    setThumbSize,
    setCopyFormat,
    setFabPosition,
    toggleItem,
    toggleExtension,
    selectFiltered,
    invertFiltered,
    copySelected,
    downloadOne,
    downloadPackage,
    downloadBatch,
    reset,
    fillSizes,
    startSniffing,
    stopSniffing,
    refresh,
    showToast,
  };
}
