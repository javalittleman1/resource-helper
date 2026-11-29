<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ExtensionChips from './components/ExtensionChips.vue';
import RangeSlider from './components/RangeSlider.vue';
import ResourceList from './components/ResourceList.vue';
import RobotIcon from './components/RobotIcon.vue';
import { copyText } from './core/clipboard.ts';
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
  if (event.key === 'Escape' && isOpen.value) {
    store.closePanel();
    return;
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
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true);
});
</script>

<template>
  <div class="rh-root" :class="{ 'rh-root-open': isOpen }">
    <div v-if="isOpen" class="rh-overlay" @click.self="store.closePanel()">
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
            <span v-if="truncated" class="rh-pill rh-pill-warn">已达单类上限</span>
            <button type="button" class="rh-icon-btn" title="重新嗅探当前页面" @click="store.refresh()">
              ⟳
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
              @click="store.fillSizes()"
            >
              {{
                sizeProgress.running
                  ? `补全中 ${sizeProgress.done}/${sizeProgress.total}`
                  : '补全大小'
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
            @sort="onSort"
            @toggle="store.toggleItem"
            @copy="copyOne"
          />
        </div>

        <footer class="rh-footer">
          <div class="rh-footer-info">
            <span class="rh-footer-selected">
              <b>{{ formatNumber(stats.selected) }}</b> / {{ formatNumber(stats.total) }} 已选
            </span>
            <span v-if="hasFilter" class="rh-muted">当前筛选后显示 {{ formatNumber(stats.filtered) }} 条</span>
            <span v-else class="rh-muted">按 Esc 关闭 · Alt+Shift+R 呼出</span>
          </div>
          <div class="rh-footer-actions">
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
      type="button"
      class="rh-fab"
      data-fab
      title="打开资源助手（Alt+Shift+R）"
      aria-label="打开资源助手"
      @click="store.openPanel()"
    >
      <RobotIcon :size="40" />
      <span v-if="totalCount > 0" class="rh-fab-badge" data-fab-badge>
        {{ fabBadge }}
      </span>
    </button>

    <div v-if="toast" :key="toast.id" class="rh-toast" :class="`rh-toast-${toast.type}`" role="status">
      {{ toast.message }}
    </div>
  </div>
</template>
