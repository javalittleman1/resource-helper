<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import DownloadResults from './components/DownloadResults.vue';
import ExtensionChips from './components/ExtensionChips.vue';import RangeSlider from './components/RangeSlider.vue';
import ResourceList from './components/ResourceList.vue';
import RobotIcon from './components/RobotIcon.vue';
import { VERSION } from './version.ts';
import { copyText } from './core/clipboard.ts';
import { clampFabPosition } from './core/fab.ts';
import { batchBlockReason, packageBlockReason } from './core/download.ts';
import { formatBytes, formatNumber } from './core/format.ts';
import type { CopyFormat, ResourceItem, ResourceKind, SortKey } from './core/types.ts';
import { useResourceStore } from './store/useResourceStore.ts';

const store = useResourceStore();
const {
  filter,
  activeKind,
  sorts,
  thumbSize,
  copyFormat,
  fabPosition,
  zipByType,
  downloadState,
  downloadFailures,
  downloadResult,
  failureByUrl,
  selectedCurrent,
  selectedKnownSize,
  isOpen,
  toast,
  sizeProgress,
  stats,
  totalCount,
  knownSizeCount,
  maxKnown,
  extensionStats,
  itemsByKind,
  sortedByKind,
  truncated,
  filterError,
} = store;

const kindTabs: { kind: ResourceKind; label: string; icon: string }[] = [
  { kind: 'image', label: '图片', icon: '🖼️' },
  { kind: 'video', label: '视频', icon: '🎬' },
  { kind: 'audio', label: '音频', icon: '🎵' },
  { kind: 'link', label: '链接', icon: '🔗' },
];

const searchInput = ref<HTMLInputElement | null>(null);

const currentSort = computed(() => sorts[activeKind.value]);
const currentItems = computed(() => sortedByKind.value[activeKind.value]);
const sizeMax = computed(() => Math.max(1, maxKnown.value));
const sizeStep = computed(() => Math.max(1, Math.round(sizeMax.value / 200)));
const minSizeText = computed(() =>
  filter.minSize > 0 ? `≥ ${formatBytes(filter.minSize)}` : '不限',
);
const thumbLabel = computed(() => {
  const level = thumbSize.value <= 120 ? '小' : thumbSize.value <= 220 ? '中' : '大';
  return `${level} · ${thumbSize.value}px`;
});
const hasFilter = computed(
  () => filter.keyword.trim() !== '' || filter.minSize > 0 || filter.hideUnknownSize,
);
const canFetchSizes = computed(() => store.sizeFetcherAvailable());
const fabBadge = computed(() =>
  totalCount.value > 99 ? '99+' : String(formatNumber(totalCount.value)),
);

const packageReason = computed(() =>
  packageBlockReason(
    activeKind.value,
    selectedCurrent.value.length,
    selectedKnownSize.value,
    downloadState.running,
  ),
);
const batchReason = computed(() =>
  batchBlockReason(activeKind.value, selectedCurrent.value.length, downloadState.running),
);
const packageTitle = computed(
  () =>
    packageReason.value ||
    `将已勾选的 ${selectedCurrent.value.length} 张图片打包为 ZIP（${formatBytes(selectedKnownSize.value)}）`,
);
const batchTitle = computed(
  () =>
    batchReason.value ||
    `逐个下载已勾选的 ${selectedCurrent.value.length} 张图片`,
);
const downloadProgressLabel = computed(() => {
  if (downloadState.mode === 'zip') return '打包下载';
  if (downloadState.mode === 'single') return '下载中';
  return '批量下载';
});

async function downloadOne(item: ResourceItem): Promise<void> {
  await store.downloadOne(item);
}

/* ---------- draggable floating robot ---------- */

const FAB_SIZE_FALLBACK = 64;
const DRAG_THRESHOLD = 4;

let overlayPressed = false;

function onOverlayPointerDown(event: PointerEvent): void {
  const onBackdrop = event.target === event.currentTarget;
  const primaryButton = event.pointerType !== 'mouse' || event.button === 0;
  overlayPressed = onBackdrop && primaryButton;
}

function onOverlayPointerUp(event: PointerEvent): void {
  const shouldClose = overlayPressed && event.target === event.currentTarget;
  overlayPressed = false;
  if (shouldClose) store.closePanel();
}

function onOverlayPointerCancel(): void {
  overlayPressed = false;
}

const fabRef = ref<HTMLButtonElement | null>(null);
const dragging = ref(false);
const dragPosition = ref<{ x: number; y: number } | null>(null);

let dragState: {
  pointerId: number;
  startX: number;
  startY: number;
  originLeft: number;
  originTop: number;
  moved: boolean;
} | null = null;
let suppressClick = false;
let suppressTimer: ReturnType<typeof setTimeout> | null = null;

const effectiveFabPosition = computed(() => dragPosition.value ?? fabPosition.value);

const fabStyle = computed<Record<string, string>>((): Record<string, string> => {
  const position = effectiveFabPosition.value;
  if (!position) return {};
  return {
    left: `${position.x}px`,
    top: `${position.y}px`,
    right: 'auto',
    bottom: 'auto',
  };
});

function clampFab(x: number, y: number): { x: number; y: number } {
  return clampFabPosition(
    x,
    y,
    window.innerWidth,
    window.innerHeight,
    fabRef.value?.offsetWidth || FAB_SIZE_FALLBACK,
  );
}

function clampStoredFabPosition(): void {
  if (dragState || dragPosition.value) return;
  const position = fabPosition.value;
  if (!position) return;
  const next = clampFab(position.x, position.y);
  if (next.x !== position.x || next.y !== position.y) store.setFabPosition(next);
}

function onFabPointerDown(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const fab = fabRef.value;
  if (!fab) return;

  const rect = fab.getBoundingClientRect();
  dragState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    originLeft: rect.left,
    originTop: rect.top,
    moved: false,
  };

  try {
    fab.setPointerCapture(event.pointerId);
  } catch {
    /* synthetic events have no active pointer to capture */
  }
}

function onFabPointerMove(event: PointerEvent): void {
  if (!dragState || event.pointerId !== dragState.pointerId) return;

  const dx = event.clientX - dragState.startX;
  const dy = event.clientY - dragState.startY;
  if (!dragState.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

  dragState.moved = true;
  dragging.value = true;
  event.preventDefault();
  dragPosition.value = clampFab(dragState.originLeft + dx, dragState.originTop + dy);
}

function onFabPointerUp(event: PointerEvent): void {
  if (!dragState || event.pointerId !== dragState.pointerId) return;

  const moved = dragState.moved;
  dragState = null;
  dragging.value = false;

  try {
    fabRef.value?.releasePointerCapture(event.pointerId);
  } catch {
    /* already released */
  }

  if (!moved) return;

  if (dragPosition.value) store.setFabPosition(dragPosition.value);
  dragPosition.value = null;

  // A real click fires right after pointerup; swallow only that click.
  suppressClick = true;
  if (suppressTimer !== null) clearTimeout(suppressTimer);
  suppressTimer = setTimeout(() => {
    suppressClick = false;
    suppressTimer = null;
  }, 0);
}

function onFabPointerCancel(): void {
  if (!dragState) return;
  dragState = null;
  dragging.value = false;
  dragPosition.value = null;
}

function onFabClick(): void {
  if (suppressClick) {
    suppressClick = false;
    if (suppressTimer !== null) {
      clearTimeout(suppressTimer);
      suppressTimer = null;
    }
    return;
  }
  store.openPanel();
}

function onWindowResize(): void {
  clampStoredFabPosition();
  if (dragPosition.value) {
    dragPosition.value = clampFab(dragPosition.value.x, dragPosition.value.y);
  }
}

function setActiveKind(kind: ResourceKind): void {
  store.setActiveKind(kind);
}

function onSort(key: SortKey): void {
  store.setSort(key);
}

async function copyOne(item: ResourceItem): Promise<void> {
  const ok = await copyText(item.url);
  store.showToast(ok ? '链接已复制' : '复制失败', ok ? 'success' : 'error');
}

function onFormatChange(event: Event): void {
  store.setCopyFormat((event.target as HTMLSelectElement).value as CopyFormat);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (downloadResult.open) {
      store.closeDownloadResults();
      return;
    }
    if (isOpen.value) {
      store.closePanel();
      return;
    }
  }
  if (event.altKey && event.shiftKey && (event.key === 'r' || event.key === 'R')) {
    event.preventDefault();
    store.togglePanel();
  }
}

watch(isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  searchInput.value?.focus();
});

watch(activeKind, () => {
  if (filter.minSize > sizeMax.value) filter.minSize = 0;
});

onMounted(() => {
  store.startSniffing();
  store.ensureActiveTab();
  window.addEventListener('keydown', onKeydown, true);
  window.addEventListener('resize', onWindowResize);
  void nextTick(clampStoredFabPosition);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true);
  window.removeEventListener('resize', onWindowResize);
  if (suppressTimer !== null) {
    clearTimeout(suppressTimer);
    suppressTimer = null;
  }
});
</script>

<template>
  <div class="rh-root" :class="{ 'rh-root-open': isOpen }">
    <div
      v-if="isOpen"
      class="rh-overlay"
      @pointerdown="onOverlayPointerDown"
      @pointerup="onOverlayPointerUp"
      @pointercancel="onOverlayPointerCancel"
    >
      <section class="rh-panel" role="dialog" aria-modal="true" aria-label="资源助手">
        <header class="rh-header">
          <div class="rh-brand">
            <span class="rh-brand-icon"><RobotIcon :size="36" /></span>
            <div class="rh-brand-text">
              <h1>资源助手</h1>
              <p>嗅探当前页面的图片、视频、音频与链接</p>
            </div>
          </div>
          <div class="rh-header-actions">
            <span class="rh-pill" data-header-total>共 {{ formatNumber(totalCount) }} 项</span>
            <span class="rh-pill rh-version-pill" data-version>v{{ VERSION }}</span>
            <span v-if="truncated" class="rh-pill rh-pill-warn">已达单类上限</span>
            <button
              type="button"
              class="rh-header-btn rh-rescan-btn"
              data-rescan
              title="重新扫描当前页面的资源（打开面板时也会自动扫描）"
              @click="store.refresh()"
            >
              <span aria-hidden="true">⟳</span>
              <span class="rh-rescan-label">重新嗅探</span>
            </button>
            <button type="button" class="rh-icon-btn" title="关闭（Esc）" @click="store.closePanel()">
              ✕
            </button>
          </div>
        </header>

        <nav class="rh-tabs" role="tablist" aria-label="资源分类">
          <button
            v-for="tab in kindTabs"
            :key="tab.kind"
            type="button"
            class="rh-tab"
            :class="{ 'rh-tab-active': activeKind === tab.kind }"
            role="tab"
            :aria-selected="activeKind === tab.kind"
            :data-tab="tab.kind"
            @click="setActiveKind(tab.kind)"
          >
            <span class="rh-tab-icon" aria-hidden="true">{{ tab.icon }}</span>
            <span>{{ tab.label }}</span>
            <span class="rh-tab-count" :data-tab-count="tab.kind">
              {{ formatNumber(itemsByKind[tab.kind].length) }}
            </span>
          </button>
        </nav>

        <div class="rh-controls">
          <div class="rh-filter-row">
            <div class="rh-search">
              <span class="rh-search-icon" aria-hidden="true">⌕</span>
              <input
                ref="searchInput"
                v-model="filter.keyword"
                type="text"
                class="rh-search-input"
                data-filter-input
                placeholder="按 URL 过滤：包含字符，或切换为正则，如 \.(png|jpg)(\?|$)"
                spellcheck="false"
                autocomplete="off"
              />
              <button
                v-if="filter.keyword"
                type="button"
                class="rh-search-clear"
                title="清空过滤"
                @click="filter.keyword = ''"
              >
                ✕
              </button>
            </div>
            <div class="rh-mode" role="group" aria-label="匹配方式">
              <button
                type="button"
                :class="{ active: filter.mode === 'contains' }"
                data-mode="contains"
                @click="filter.mode = 'contains'"
              >
                包含
              </button>
              <button
                type="button"
                :class="{ active: filter.mode === 'regex' }"
                data-mode="regex"
                @click="filter.mode = 'regex'"
              >
                正则
              </button>
            </div>
            <label class="rh-check-label">
              <input v-model="filter.caseSensitive" type="checkbox" />
              区分大小写
            </label>
          </div>

          <div v-if="filterError" class="rh-error" data-filter-error>
            {{ filterError }}
          </div>

          <div class="rh-stats-row">
            <span class="rh-stat">
              已选 <b data-selected-count>{{ formatNumber(stats.selected) }}</b>
            </span>
            <span class="rh-stat-divider">/</span>
            <span class="rh-stat">
              当前 <b data-filtered-count>{{ formatNumber(stats.filtered) }}</b>
            </span>
            <span class="rh-stat-divider">/</span>
            <span class="rh-stat">
              总数 <b data-total-count>{{ formatNumber(stats.total) }}</b>
            </span>
            <span v-if="hasFilter" class="rh-filter-badge">已过滤</span>
            <span class="rh-stats-spacer"></span>
            <button type="button" class="rh-text-btn" @click="store.selectFiltered(true)">全选</button>
            <button type="button" class="rh-text-btn" @click="store.invertFiltered()">反选</button>
            <button type="button" class="rh-text-btn" @click="store.selectFiltered(false)">
              清空勾选
            </button>
          </div>

          <ExtensionChips
            v-if="activeKind !== 'link'"
            :stats="extensionStats"
            @toggle="store.toggleExtension"
          />

          <div class="rh-slider-row">
            <RangeSlider
              v-model="filter.minSize"
              label="文件大小"
              :min="0"
              :max="sizeMax"
              :step="sizeStep"
              :value-text="minSizeText"
              :disabled="maxKnown === 0"
            />
            <label class="rh-check-label">
              <input v-model="filter.hideUnknownSize" type="checkbox" />
              隐藏未知大小
            </label>
            <button
              v-if="canFetchSizes"
              type="button"
              class="rh-ghost-btn"
              :class="{ active: sizeProgress.running }"
              data-size-fetch
              :title="sizeProgress.running ? '取消补全' : '补全未知大小和类型'"
              @click="store.fillSizes()"
            >
              {{
                sizeProgress.running
                  ? `补全中 ${sizeProgress.done}/${sizeProgress.total}`
                  : '补全信息'
              }}
            </button>
            <span v-if="canFetchSizes" class="rh-muted rh-size-hint">
              已知大小 {{ knownSizeCount }} / {{ stats.filtered }}
            </span>
            <RangeSlider
              v-if="activeKind === 'image'"
              v-model="thumbSize"
              label="预览尺寸"
              :min="80"
              :max="320"
              :step="10"
              :value-text="thumbLabel"
            />
          </div>
        </div>

        <div class="rh-list-wrap">
          <ResourceList
            :key="activeKind"
            :kind="activeKind"
            :items="currentItems"
            :sort-key="currentSort.key"
            :sort-dir="currentSort.dir"
            :thumb-size="thumbSize"
            :failures="failureByUrl"
            @sort="onSort"
            @toggle="store.toggleItem"
            @copy="copyOne"
            @download="downloadOne"
          />
        </div>

        <footer class="rh-footer">
          <div class="rh-footer-info">
            <span class="rh-footer-selected">
              <b>{{ formatNumber(stats.selected) }}</b> / {{ formatNumber(stats.total) }} 已选
            </span>
            <span v-if="hasFilter" class="rh-muted">当前筛选后显示 {{ formatNumber(stats.filtered) }} 条</span>
            <span v-else class="rh-muted">按 Esc 关闭 · Alt+Shift+R 呼出</span>
            <span v-if="downloadState.running" class="rh-download-progress" data-download-progress>
              {{ downloadProgressLabel }}
              {{ downloadState.done }} / {{ downloadState.total }}
            </span>
            <button
              v-if="downloadFailures.length > 0"
              type="button"
              class="rh-fail-chip"
              data-failure-chip
              @click="store.openDownloadResults()"
            >
              下载失败 {{ downloadFailures.length }}
            </button>
          </div>
          <div class="rh-footer-actions">
            <div class="rh-download-group">
              <span class="rh-download-wrap" :title="packageTitle">
                <button
                  type="button"
                  class="rh-download-btn"
                  data-package
                  :disabled="Boolean(packageReason)"
                  @click="store.downloadPackage()"
                >
                  打包下载
                </button>
              </span>
              <label class="rh-check-label rh-zip-split" title="按扩展名分文件夹">
                <input
                  v-model="zipByType"
                  type="checkbox"
                  data-zip-by-type
                  :disabled="activeKind !== 'image' || downloadState.running"
                />
                区分类型
              </label>
              <span class="rh-download-wrap" :title="batchTitle">
                <button
                  type="button"
                  class="rh-download-btn"
                  data-batch
                  :disabled="Boolean(batchReason)"
                  @click="store.downloadBatch()"
                >
                  批量下载
                </button>
              </span>
            </div>
            <select
              class="rh-format-select"
              :value="copyFormat"
              aria-label="复制格式"
              data-copy-format
              @change="onFormatChange"
            >
              <option value="text">纯链接</option>
              <option value="markdown">Markdown</option>
              <option value="html">HTML</option>
              <option value="json">JSON</option>
            </select>
            <button
              type="button"
              class="rh-primary"
              data-copy
              :disabled="stats.selected === 0"
              @click="store.copySelected()"
            >
              复制 {{ formatNumber(stats.selected) }} 条
            </button>
            <button type="button" class="rh-secondary" data-reset @click="store.reset()">重置</button>
          </div>
        </footer>
      </section>
    </div>

    <button
      v-if="!isOpen"
      ref="fabRef"
      type="button"
      class="rh-fab"
      :class="{ 'rh-fab-dragging': dragging }"
      :style="fabStyle"
      data-fab
      title="拖动可移动位置，点击打开资源助手（Alt+Shift+R）"
      aria-label="打开资源助手（可拖动）"
      @pointerdown="onFabPointerDown"
      @pointermove="onFabPointerMove"
      @pointerup="onFabPointerUp"
      @pointercancel="onFabPointerCancel"
      @lostpointercapture="onFabPointerCancel"
      @click="onFabClick"
    >
      <RobotIcon :size="40" />
      <span v-if="totalCount > 0" class="rh-fab-badge" data-fab-badge>
        {{ fabBadge }}
      </span>
    </button>

    <div v-if="toast" :key="toast.id" class="rh-toast" :class="`rh-toast-${toast.type}`" role="status">
      {{ toast.message }}
    </div>

    <DownloadResults
      :open="downloadResult.open"
      :failures="downloadFailures"
      :mode="downloadResult.mode"
      :success-count="downloadResult.successCount"
      :retrying="downloadState.running"
      @close="store.closeDownloadResults()"
      @retry="store.retryFailedDownloads()"
      @copy-failed="store.copyFailedLinks()"
      @export="store.exportFailedList()"
      @copy-item="store.copyFailureUrl"
      @open-item="store.openFailureUrl"
    />
  </div>
</template>
