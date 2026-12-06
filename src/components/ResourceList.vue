<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { DOWNLOAD_UNSUPPORTED_MESSAGE } from '../core/download.ts';
import { formatBytes } from '../core/format.ts';
import type { ResourceItem, ResourceKind, SortDir, SortKey } from '../core/types.ts';
import { fileNameFromUrl } from '../core/url.ts';

const props = defineProps<{
  kind: ResourceKind;
  items: ResourceItem[];
  sortKey: SortKey;
  sortDir: SortDir;
  thumbSize: number;
  failures: Map<string, string>;
}>();

const emit = defineEmits<{
  (event: 'sort', key: SortKey): void;
  (event: 'toggle', item: ResourceItem): void;
  (event: 'copy', item: ResourceItem): void;
  (event: 'download', item: ResourceItem): void;
}>();

const PAGE_SIZE = 120;
const limit = ref(PAGE_SIZE);
const failed = reactive(new Set<string>());

watch(
  () => props.items,
  () => {
    limit.value = PAGE_SIZE;
    failed.clear();
  },
);

const visibleItems = computed(() => props.items.slice(0, limit.value));
const remaining = computed(() => Math.max(0, props.items.length - limit.value));
const downloadable = computed(() => props.kind === 'image');
const gridStyle = computed<Record<string, string>>(() => ({
  '--rh-thumb': `${props.thumbSize}px`,
}));

function arrow(key: SortKey): string {
  if (props.sortKey !== key) return '↕';
  return props.sortDir === 'asc' ? '↑' : '↓';
}

function markFailed(item: ResourceItem): void {
  failed.add(item.url);
}

function failureReason(item: ResourceItem): string {
  return props.failures.get(item.url) ?? '';
}

function downloadTitle(item: ResourceItem): string {
  const reason = failureReason(item);
  if (reason) return `上次下载失败：${reason}\n点击重试`;
  return downloadable.value ? '下载此图片' : DOWNLOAD_UNSUPPORTED_MESSAGE;
}

function loadMore(): void {
  limit.value += PAGE_SIZE;
}

function isDataUrl(url: string): boolean {
  return /^data:/i.test(url);
}

function urlTitle(item: ResourceItem): string {
  if (isDataUrl(item.url)) {
    const type = item.mime || item.ext || '未知类型';
    return `base64 内嵌资源 · ${type} · ${formatBytes(item.size)}`;
  }
  return item.url;
}

function displayUrl(item: ResourceItem): string {
  if (isDataUrl(item.url)) {
    return `base64 · ${item.mime || 'data'} · ${formatBytes(item.size)}`;
  }
  return item.url;
}
</script>

<template>
  <div class="rh-list">
    <div class="rh-list-head">
      <div class="rh-sort-group">
        <span class="rh-sort-label">排序</span>
        <button
          type="button"
          class="rh-sort-btn"
          :class="{ active: sortKey === 'url' }"
          data-sort="url"
          title="按 URL 排序"
          @click="emit('sort', 'url')"
        >
          URL <span class="rh-sort-arrow">{{ arrow('url') }}</span>
        </button>
        <button
          type="button"
          class="rh-sort-btn"
          :class="{ active: sortKey === 'type' }"
          data-sort="type"
          title="按扩展名 / 文件类型排序"
          @click="emit('sort', 'type')"
        >
          类型 <span class="rh-sort-arrow">{{ arrow('type') }}</span>
        </button>
        <button
          type="button"
          class="rh-sort-btn"
          :class="{ active: sortKey === 'size' }"
          data-sort="size"
          title="按文件大小排序（未知始终居后）"
          @click="emit('sort', 'size')"
        >
          大小 <span class="rh-sort-arrow">{{ arrow('size') }}</span>
        </button>
      </div>
      <span class="rh-visible-count">
        显示 {{ Math.min(limit, items.length) }} / {{ items.length }}
      </span>
    </div>

    <div v-if="items.length === 0" class="rh-empty">
      <div class="rh-empty-icon">🛰️</div>
      <p>没有匹配的资源</p>
      <span>试试清空 URL 过滤或调低文件大小限制。</span>
    </div>

    <div v-else-if="kind === 'image'" class="rh-grid" :style="gridStyle" data-list="image">
      <article
        v-for="item in visibleItems"
        :key="item.url"
        class="rh-card"
        :class="{
          'rh-card-selected': item.selected,
          'rh-card-failed': Boolean(failureReason(item)),
        }"
        :data-url="item.url"
        :data-ext="item.ext"
        :data-size="item.size"
        :data-selected="item.selected ? 'true' : 'false'"
        role="checkbox"
        :aria-checked="item.selected"
        tabindex="0"
        @click="emit('toggle', item)"
        @keydown.space.prevent="emit('toggle', item)"
        @keydown.enter.prevent="emit('toggle', item)"
      >
        <div class="rh-thumb">
          <img
            v-if="!failed.has(item.url)"
            :src="item.url"
            :alt="fileNameFromUrl(item.url)"
            loading="lazy"
            decoding="async"
            @error="markFailed(item)"
          />
          <span v-else class="rh-thumb-fallback">🖼️</span>
          <span class="rh-card-check" aria-hidden="true">{{ item.selected ? '✓' : '' }}</span>
          <span class="rh-ext-badge">{{ item.ext || '未知' }}</span>
        </div>
        <div class="rh-card-body">
          <span class="rh-card-name" :title="urlTitle(item)">{{ fileNameFromUrl(item.url) }}</span>
          <div class="rh-card-meta">
            <span
              v-if="failureReason(item)"
              class="rh-fail-badge"
              :title="`上次下载失败：${failureReason(item)}`"
              >失败</span
            >
            <span class="rh-size">{{ formatBytes(item.size) }}</span>
            <div class="rh-card-actions">
              <button
                type="button"
                class="rh-mini-btn"
                :class="{ 'rh-mini-btn-failed': Boolean(failureReason(item)) }"
                :title="downloadTitle(item)"
                @click.stop="emit('download', item)"
              >
                下载
              </button>
              <button type="button" class="rh-mini-btn" title="复制链接" @click.stop="emit('copy', item)">
                复制
              </button>
              <a
                class="rh-mini-link"
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                title="在新标签页打开"
                @click.stop
                >↗</a
              >
            </div>
          </div>
        </div>
      </article>
    </div>

    <div v-else class="rh-table" :data-list="kind">
      <div class="rh-table-head" aria-hidden="true">
        <span class="rh-col-check"></span>
        <span>类型</span>
        <span>URL</span>
        <span>大小</span>
        <span class="rh-col-actions">操作</span>
      </div>
      <div
        v-for="item in visibleItems"
        :key="item.url"
        class="rh-row"
        :class="{
          'rh-row-selected': item.selected,
          'rh-row-failed': Boolean(failureReason(item)),
        }"
        :data-url="item.url"
        :data-ext="item.ext"
        :data-size="item.size"
        :data-selected="item.selected ? 'true' : 'false'"
      >
        <label class="rh-row-check">
          <input
            type="checkbox"
            :checked="item.selected"
            :aria-label="`勾选 ${fileNameFromUrl(item.url)}`"
            @change="emit('toggle', item)"
          />
        </label>
        <span class="rh-type-badge">{{ item.ext || (item.mime ? item.mime.split('/')[1] : '—') }}</span>
        <div class="rh-url-cell">
          <a
            class="rh-url"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="urlTitle(item)"
            @click.stop
            >{{ displayUrl(item) }}</a
          >
          <span
            v-if="failureReason(item)"
            class="rh-fail-badge"
            :title="`上次下载失败：${failureReason(item)}`"
            >失败</span
          >
        </div>
        <span class="rh-size" :title="item.size > 0 ? `${item.size} B` : '大小未知'">
          {{ formatBytes(item.size) }}
        </span>
        <div class="rh-row-actions">
          <span
            class="rh-download-hint"
            :title="downloadTitle(item)"
          >
            <button
              type="button"
              class="rh-mini-btn"
              :class="{ 'rh-mini-btn-failed': Boolean(failureReason(item)) }"
              :disabled="!downloadable"
              @click="emit('download', item)"
            >
              下载
            </button>
          </span>
          <button type="button" class="rh-mini-btn" title="复制链接" @click="emit('copy', item)">复制</button>
          <a
            class="rh-mini-link"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            title="在新标签页打开"
            >↗</a
          >
        </div>
      </div>
    </div>

    <button v-if="remaining > 0" type="button" class="rh-more" @click="loadMore">
      加载更多（剩余 {{ remaining }} 条）
    </button>
  </div>
</template>
