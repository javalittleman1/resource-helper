<script setup lang="ts">
import { reactive } from 'vue';
import type { DownloadFailure } from '../core/download.ts';
import { formatBytes } from '../core/format.ts';
import { shortenUrl } from '../core/url.ts';

const props = defineProps<{
  open: boolean;
  failures: DownloadFailure[];
  mode: 'zip' | 'batch' | 'single' | null;
  successCount: number;
  retrying: boolean;
}>();

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'retry'): void;
  (event: 'copyFailed'): void;
  (event: 'export'): void;
  (event: 'copyItem', failure: DownloadFailure): void;
  (event: 'openItem', failure: DownloadFailure): void;
}>();

const brokenThumbs = reactive(new Set<string>());

const modeLabel = (): string => {
  if (props.mode === 'zip') return '打包下载';
  if (props.mode === 'batch') return '批量下载';
  return '单张下载';
};

function displayUrl(failure: DownloadFailure): string {
  if (/^data:/i.test(failure.item.url)) {
    return `内嵌 data URL · ${failure.item.mime || failure.item.ext || '未知类型'} · ${formatBytes(failure.item.size)}`;
  }
  return shortenUrl(failure.item.url, 110);
}

function markBroken(url: string): void {
  brokenThumbs.add(url);
}
</script>

<template>
  <div v-if="open" class="rh-result-overlay" @click.self="emit('close')">
    <section
      class="rh-result-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rh-result-title"
    >
      <header class="rh-result-header">
        <div>
          <h2 id="rh-result-title">下载结果</h2>
          <p>
            {{ modeLabel() }} · 成功 {{ successCount }} · 失败 {{ failures.length }}
          </p>
        </div>
        <button
          type="button"
          class="rh-icon-btn"
          data-result-close
          title="关闭"
          @click="emit('close')"
        >
          ✕
        </button>
      </header>

      <p v-if="mode === 'zip'" class="rh-result-hint">
        成功的图片已打包下载；重试失败项会生成 资源助手-失败重试.zip。
      </p>
      <p v-else-if="mode === 'batch'" class="rh-result-hint">
        批量下载无法检测浏览器是否拦截了“多个文件下载”。如果文件没有保存，请允许下载后重试。
      </p>

      <div class="rh-result-list">
        <article
          v-for="failure in failures"
          :key="failure.item.url"
          class="rh-result-item"
          :data-failure-url="failure.item.url"
        >
          <div class="rh-result-thumb">
            <img
              v-if="!brokenThumbs.has(failure.item.url)"
              :src="failure.item.url"
              :alt="failure.name"
              loading="lazy"
              decoding="async"
              @error="markBroken(failure.item.url)"
            />
            <span v-else>{{ (failure.item.ext || 'IMG').toUpperCase() }}</span>
          </div>
          <div class="rh-result-info">
            <strong>{{ failure.name }}</strong>
            <span class="rh-result-reason">{{ failure.reason }}</span>
            <span class="rh-result-url" :title="displayUrl(failure)">{{ displayUrl(failure) }}</span>
          </div>
          <div class="rh-result-actions">
            <button type="button" class="rh-mini-btn" @click="emit('copyItem', failure)">复制</button>
            <button type="button" class="rh-mini-btn" @click="emit('openItem', failure)">打开</button>
          </div>
        </article>
      </div>

      <footer class="rh-result-footer">
        <button
          type="button"
          class="rh-primary"
          data-result-retry
          :disabled="retrying"
          @click="emit('retry')"
        >
          {{ retrying ? '重试中…' : '重试失败项' }}
        </button>
        <button type="button" class="rh-secondary" data-result-copy @click="emit('copyFailed')">
          复制失败链接
        </button>
        <button type="button" class="rh-secondary" data-result-export @click="emit('export')">
          导出失败清单
        </button>
        <button type="button" class="rh-text-btn" @click="emit('close')">关闭</button>
      </footer>
    </section>
  </div>
</template>
