<script setup lang="ts">
import type { ExtensionStat } from '../core/types.ts';

defineProps<{ stats: ExtensionStat[] }>();

const emit = defineEmits<{ (event: 'toggle', ext: string): void }>();
</script>

<template>
  <div class="rh-chips" role="group" aria-label="按扩展名勾选">
    <span class="rh-chips-label">扩展名</span>
    <button
      v-for="stat in stats"
      :key="stat.ext || 'unknown'"
      type="button"
      class="rh-chip"
      :class="{
        'rh-chip-checked': stat.count > 0 && stat.selected === stat.count,
        'rh-chip-partial': stat.selected > 0 && stat.selected < stat.count,
        'rh-chip-empty': stat.count === 0,
      }"
      :data-ext="stat.ext || 'unknown'"
      :data-count="stat.count"
      :data-selected="stat.selected"
      :aria-pressed="stat.count > 0 && stat.selected === stat.count"
      :title="`${stat.label}：当前筛选中 ${stat.count} 个，已选 ${stat.selected} 个，共 ${stat.total} 个`"
      @click="emit('toggle', stat.ext)"
    >
      <span class="rh-chip-mark" aria-hidden="true">
        {{ stat.count > 0 && stat.selected === stat.count ? '✓' : stat.selected > 0 ? '−' : '' }}
      </span>
      <span class="rh-chip-ext">{{ stat.label }}</span>
      <span class="rh-chip-count">{{
        stat.selected === stat.count ? stat.count : `${stat.selected}/${stat.count}`
      }}</span>
    </button>
    <span v-if="stats.length === 0" class="rh-muted">暂无扩展名数据</span>
  </div>
</template>
